<?php

namespace Tests\Unit\Support;

use App\Support\MySqlDump;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use PDOStatement;
use Tests\TestCase;

/**
 * The INSERT syntax this dumper emits is MySQL's, but backtick identifiers
 * and quoted literals are also accepted by SQLite. Executing the emitted SQL
 * on whatever driver the suite uses (SQLite locally, MySQL 8 in CI) proves the
 * escaping round-trips instead of asserting one driver's quoting style.
 */
class MySqlDumpTest extends TestCase
{
    protected function tearDown(): void
    {
        Schema::dropIfExists('dump_probe');
        Schema::dropIfExists('dump_batch');
        parent::tearDown();
    }

    public function test_insert_statement_round_trips_rows_through_the_connection(): void
    {
        Schema::create('dump_probe', function (Blueprint $table): void {
            $table->integer('id');
            $table->text('title')->nullable();
            $table->text('body')->nullable();
        });
        DB::table('dump_probe')->insert([
            ['id' => 1, 'title' => "O'Brien \\ back\nline", 'body' => 'emoji 😀 <p>&amp;</p>'],
            ['id' => 2, 'title' => null, 'body' => "it's"],
            ['id' => 3, 'title' => '0', 'body' => ''],
        ]);
        $columns = ['id', 'title', 'body'];
        $stored = DB::table('dump_probe')->orderBy('id')->get()->map(fn (object $row) => (array) $row)->all();
        $pdo = DB::connection()->getPdo();

        $sql = MySqlDump::insertStatement('dump_probe', $columns, $stored, $pdo);

        $this->assertStringStartsWith('INSERT INTO `dump_probe` (`id`, `title`, `body`) VALUES', $sql);
        DB::table('dump_probe')->delete();
        DB::statement($sql);

        $restored = DB::table('dump_probe')->orderBy('id')->get()->map(fn (object $row) => (array) $row)->all();
        $this->assertSame($stored, $restored);
    }

    public function test_literal_renders_null_numbers_and_binary_safely(): void
    {
        $pdo = DB::connection()->getPdo();

        $this->assertSame('NULL', MySqlDump::literal(null, $pdo));
        $this->assertSame('7', MySqlDump::literal(7, $pdo));
        $this->assertSame('1', MySqlDump::literal(true, $pdo));
        $this->assertSame('1.5', MySqlDump::literal(1.5, $pdo));
        $this->assertSame('0x00ff', MySqlDump::literal("\x00\xff", $pdo));
        $this->assertSame('0x610062', MySqlDump::literal("a\0b", $pdo));
        $this->assertSame($pdo->quote('text'), MySqlDump::literal('text', $pdo));
    }

    public function test_only_virtual_or_stored_generated_columns_are_excluded_from_inserts(): void
    {
        $this->assertTrue(MySqlDump::isGeneratedColumn('VIRTUAL GENERATED'));
        $this->assertTrue(MySqlDump::isGeneratedColumn('STORED GENERATED'));
        $this->assertFalse(MySqlDump::isGeneratedColumn('DEFAULT_GENERATED on update CURRENT_TIMESTAMP'));
        $this->assertFalse(MySqlDump::isGeneratedColumn('auto_increment'));
    }

    public function test_write_data_flushes_inserts_in_bounded_batches(): void
    {
        Schema::create('dump_batch', function (Blueprint $table): void {
            $table->integer('id');
        });
        DB::table('dump_batch')->insert(array_map(fn (int $i) => ['id' => $i], range(1, 250)));
        $rows = DB::connection()->getPdo()->query('SELECT `id` FROM `dump_batch`');
        $this->assertInstanceOf(PDOStatement::class, $rows);
        $stream = fopen('php://temp', 'w+');

        (new MySqlDump(DB::connection()->getPdo()))->writeData($stream, 'dump_batch', ['id'], $rows);

        rewind($stream);
        $sql = (string) stream_get_contents($stream);
        $this->assertSame(3, substr_count($sql, 'INSERT INTO `dump_batch` (`id`) VALUES'));
        $this->assertSame(250, preg_match_all('/^\(\d+\)/m', $sql));
        fclose($stream);
    }

    public function test_dump_rejects_a_short_write(): void
    {
        $pdo = DB::connection()->getPdo();
        $rows = $pdo->query('SELECT 42 AS id');
        $this->assertInstanceOf(PDOStatement::class, $rows);
        $stream = fopen('php://memory', 'r');

        $this->expectException(\RuntimeException::class);
        $this->expectExceptionMessage('Incomplete SQL backup write');
        (new MySqlDump($pdo))->writeData($stream, 'dump_probe', ['id'], $rows);
    }
}
