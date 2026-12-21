<?php

declare(strict_types=1);

namespace App\Support;

use Illuminate\Database\Connectors\MySqlConnector;
use PDO;
use PDOStatement;
use RuntimeException;

/**
 * Logical MySQL dump written from PHP, for hosts that cannot run mysqldump
 * (cPanel disables proc_open). Base tables and their data only: views,
 * triggers, routines and events are not dumped. The output follows
 * mysqldump's shape so the MySQL restore procedure in ops/BACKUP-RESTORE.md
 * applies unchanged.
 */
final class MySqlDump
{
    private const ROWS_PER_INSERT = 100;

    private const BYTES_PER_INSERT = 1000000;

    public function __construct(private readonly PDO $pdo) {}

    /**
     * Open a second connection so the dump streams rows unbuffered and
     * keeps its snapshot off the application's own connection.
     *
     * @param  array<string, mixed>  $connection
     */
    public static function connect(array $connection): self
    {
        return new self((new MySqlConnector)->connect($connection));
    }

    /**
     * ON UPDATE timestamps also carry a "DEFAULT_GENERATED" Extra, so only
     * VIRTUAL/STORED GENERATED marks a column that INSERT must not name.
     */
    public static function isGeneratedColumn(string $extra): bool
    {
        return preg_match('/\b(VIRTUAL|STORED) GENERATED\b/', $extra) === 1;
    }

    public static function literal(mixed $value, PDO $pdo): string
    {
        if ($value === null) {
            return 'NULL';
        }
        if (is_int($value)) {
            return (string) $value;
        }
        if (is_bool($value)) {
            return $value ? '1' : '0';
        }
        if (is_float($value)) {
            return json_encode($value) ?: (string) $value;
        }

        $value = (string) $value;

        // Binary columns (and any non-UTF-8 bytes) survive as hex literals;
        // a quoted literal would be rejected under SET NAMES utf8mb4.
        if (str_contains($value, "\0") || ! mb_check_encoding($value, 'UTF-8')) {
            return '0x'.bin2hex($value);
        }

        $quoted = $pdo->quote($value);

        if ($quoted === false) {
            throw new RuntimeException('PDO could not quote a value for the dump.');
        }

        return $quoted;
    }

    /**
     * @param  list<string>  $columns
     * @param  list<array<string, mixed>>  $rows
     */
    public static function insertStatement(string $table, array $columns, array $rows, PDO $pdo): string
    {
        $tuples = array_map(
            fn (array $row): string => '('.implode(', ', array_map(fn (string $column) => self::literal($row[$column] ?? null, $pdo), $columns)).')',
            $rows,
        );

        return sprintf(
            "INSERT INTO %s (%s) VALUES\n%s;\n",
            self::identifier($table),
            implode(', ', array_map(self::identifier(...), $columns)),
            implode(",\n", $tuples),
        );
    }

    /** @param  resource  $stream */
    public function writeTo($stream): void
    {
        $this->pdo->setAttribute(PDO::MYSQL_ATTR_USE_BUFFERED_QUERY, false);
        // Same guarantees as mysqldump --single-transaction --tz-utc.
        $this->pdo->exec('SET SESSION TRANSACTION ISOLATION LEVEL REPEATABLE READ');
        $this->pdo->exec("SET time_zone = '+00:00'");
        $this->pdo->exec('START TRANSACTION WITH CONSISTENT SNAPSHOT');

        try {
            self::write($stream, self::header($this->scalar('SELECT DATABASE()'), $this->scalar('SELECT VERSION()')));

            $tables = array_filter($this->rows('SHOW FULL TABLES'), fn (array $row): bool => $row['Table_type'] === 'BASE TABLE');
            if ($tables === []) {
                throw new RuntimeException('No base tables visible for backup.');
            }
            foreach ($tables as $table) {
                $this->writeTable($stream, array_values($table)[0]);
            }

            self::write($stream, self::footer());
        } finally {
            $this->pdo->exec('ROLLBACK');
            $this->pdo->setAttribute(PDO::MYSQL_ATTR_USE_BUFFERED_QUERY, true);
        }
    }

    /**
     * Stream one statement's rows as batched INSERTs.
     *
     * @param  resource  $stream
     * @param  list<string>  $columns
     */
    public function writeData($stream, string $table, array $columns, PDOStatement $rows): void
    {
        $batch = [];
        $bytes = 0;

        while (($row = $rows->fetch(PDO::FETCH_ASSOC)) !== false) {
            $batch[] = $row;
            $bytes += array_sum(array_map(fn (mixed $value): int => is_string($value) ? strlen($value) : 8, $row));

            if (count($batch) >= self::ROWS_PER_INSERT || $bytes >= self::BYTES_PER_INSERT) {
                self::write($stream, self::insertStatement($table, $columns, $batch, $this->pdo));
                $batch = [];
                $bytes = 0;
            }
        }

        if ($batch !== []) {
            self::write($stream, self::insertStatement($table, $columns, $batch, $this->pdo));
        }
    }

    private static function identifier(string $name): string
    {
        if (strpbrk($name, "\r\n") !== false) {
            throw new RuntimeException('Unsupported newline in database identifier.');
        }

        return '`'.str_replace('`', '``', $name).'`';
    }

    private static function header(string $database, string $version): string
    {
        $database = str_replace(["\r", "\n"], ' ', $database);

        return <<<SQL
            -- MySQL dump 10.13  (native PHP dump; mysqldump unavailable)
            --
            -- Host: localhost    Database: {$database}
            -- ------------------------------------------------------
            -- Server version\t{$version}

            /*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
            /*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
            /*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
            /*!50503 SET NAMES utf8mb4 */;
            /*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
            /*!40103 SET TIME_ZONE='+00:00' */;
            /*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
            /*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
            /*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
            /*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;


            SQL;
    }

    private static function footer(): string
    {
        $completed = gmdate('Y-m-d H:i:s');

        return <<<SQL

            /*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

            /*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
            /*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
            /*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
            /*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
            /*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
            /*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
            /*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;

            -- Dump completed on {$completed}

            SQL;
    }

    /** @param  resource  $stream */
    private static function write($stream, string $sql): void
    {
        if (fwrite($stream, $sql) !== strlen($sql)) {
            throw new RuntimeException('Incomplete SQL backup write.');
        }
    }

    /** @param  resource  $stream */
    private function writeTable($stream, string $table): void
    {
        $columns = $this->rows('SHOW COLUMNS FROM '.self::identifier($table));
        $insertable = array_values(array_filter(
            $columns,
            fn (array $column): bool => ! self::isGeneratedColumn((string) ($column['Extra'] ?? '')),
        ));
        $create = $this->rows('SHOW CREATE TABLE '.self::identifier($table))[0]
            ?? throw new RuntimeException("SHOW CREATE TABLE returned nothing for {$table}.");

        self::write($stream, "\n--\n-- Table structure for table ".self::identifier($table)."\n--\n\n");
        self::write($stream, 'DROP TABLE IF EXISTS '.self::identifier($table).";\n");
        self::write($stream, "/*!40101 SET @saved_cs_client     = @@character_set_client */;\n/*!50503 SET character_set_client = utf8mb4 */;\n");
        self::write($stream, $create['Create Table'].";\n");
        self::write($stream, "/*!40101 SET character_set_client = @saved_cs_client */;\n\n");

        self::write($stream, "--\n-- Dumping data for table ".self::identifier($table)."\n--\n\n");
        self::write($stream, 'LOCK TABLES '.self::identifier($table)." WRITE;\n");
        self::write($stream, '/*!40000 ALTER TABLE '.self::identifier($table)." DISABLE KEYS */;\n");

        if ($insertable !== []) {
            $names = array_map(fn (array $column): string => (string) $column['Field'], $insertable);
            $rows = $this->pdo->query('SELECT '.implode(', ', array_map(self::identifier(...), $names)).' FROM '.self::identifier($table));

            if ($rows === false) {
                throw new RuntimeException("SELECT failed for {$table}.");
            }

            try {
                $this->writeData($stream, $table, $names, $rows);
            } finally {
                $rows->closeCursor();
            }
        }

        self::write($stream, '/*!40000 ALTER TABLE '.self::identifier($table)." ENABLE KEYS */;\n");
        self::write($stream, "UNLOCK TABLES;\n");
    }

    private function scalar(string $sql): string
    {
        return (string) array_values($this->rows($sql)[0])[0];
    }

    /** @return list<array<string, mixed>> */
    private function rows(string $sql): array
    {
        $statement = $this->pdo->query($sql);

        if ($statement === false) {
            throw new RuntimeException("Query failed: {$sql}");
        }

        try {
            return $statement->fetchAll(PDO::FETCH_ASSOC);
        } finally {
            $statement->closeCursor();
        }
    }
}
