#!/usr/bin/env bash

#
# mysql-health-check.sh - MySQL Health Check Script
#
# Performs comprehensive MySQL health checks including connection testing,
# database validation, permission verification, and connection pool status.
#
# Exit codes:
#   0 - All checks passed
#   1 - Critical failures found
#   2 - Warnings found (no critical failures)
#
# Usage:
#   ./mysql-health-check.sh [OPTIONS]
#
# Options:
#   -h, --help              Show this help message
#   -H, --host HOST         MySQL host (default: from DB_HOST env or localhost)
#   -P, --port PORT         MySQL port (default: from DB_PORT env or 3306)
#   -u, --user USER         MySQL user (default: from DB_USERNAME env)
#   -p, --password PASS     MySQL password (default: from DB_PASSWORD env)
#   -d, --database DB       Database name (default: from DB_DATABASE env)
#   -o, --output FILE       Write JSON report to file
#   -q, --quiet             Suppress stdout output
#
# Examples:
#   ./mysql-health-check.sh
#   ./mysql-health-check.sh -H 127.0.0.1 -P 3306 -u root -d mydb
#   ./mysql-health-check.sh --output /var/log/mysql-health.json
#

set -euo pipefail

readonly SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
readonly PROJECT_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"
readonly SCRIPT_NAME="$(basename "${BASH_SOURCE[0]}")"
readonly VERSION="1.0.0"

# Default options (will be overridden by env vars and cli args)
DB_HOST="${DB_HOST:-localhost}"
DB_PORT="${DB_PORT:-3306}"
DB_USER="${DB_USERNAME:-}"
DB_PASS="${DB_PASSWORD:-}"
# AUD-32: password travels via MYSQL_PWD, never argv (ps-visible).
export MYSQL_PWD="${DB_PASS:-}"
DB_NAME="${DB_DATABASE:-}"
OUTPUT_FILE=""
QUIET=false

# Colors for terminal output
readonly RED='\033[0;31m'
readonly GREEN='\033[0;32m'
readonly YELLOW='\033[0;33m'
readonly NC='\033[0m'

# Result tracking
declare -a ERRORS=()
declare -a WARNINGS=()
declare -a PASSED=()
declare -a METRIC_KEYS=()
declare -a METRIC_VALUES=()

#------------------------------------------------------------------------------
# Utility Functions
#------------------------------------------------------------------------------

print_usage() {
    cat << EOF
${SCRIPT_NAME} v${VERSION} - MySQL Health Check

USAGE:
    ${SCRIPT_NAME} [OPTIONS]

OPTIONS:
    -h, --help              Show this help message
    -H, --host HOST         MySQL host (default: ${DB_HOST})
    -P, --port PORT         MySQL port (default: ${DB_PORT})
    -u, --user USER         MySQL user (default: from DB_USERNAME env)
    -p, --password PASS     MySQL password (default: from DB_PASSWORD env)
    -d, --database DB       Database name (default: from DB_DATABASE env)
    -o, --output FILE       Write JSON report to file
    -q, --quiet             Suppress stdout output

EXIT CODES:
    0 - All checks passed
    1 - Critical failures found
    2 - Warnings found (no critical failures)

EXAMPLES:
    ${SCRIPT_NAME}
    ${SCRIPT_NAME} -H 127.0.0.1 -P 3306 -u root -d mydb
    ${SCRIPT_NAME} --output /var/log/mysql-health.json

REQUIREMENTS:
    - mysql client must be installed
    - jq must be installed for JSON output
EOF
}

log_info() {
    [[ "${QUIET}" == "true" ]] && return
    echo -e "${GREEN}[PASS]${NC} $1"
}

log_warning() {
    [[ "${QUIET}" == "true" ]] && return
    echo -e "${YELLOW}[WARN]${NC} $1" >&2
}

log_error() {
    echo -e "${RED}[FAIL]${NC} $1" >&2
}

add_result() {
    local status="$1"
    local check="$2"
    local message="$3"
    
    case "${status}" in
        error)
            ERRORS+=("{\"check\":\"${check}\",\"message\":\"${message}\"}")
            log_error "${check}: ${message}"
            ;;
        warning)
            WARNINGS+=("{\"check\":\"${check}\",\"message\":\"${message}\"}")
            log_warning "${check}: ${message}"
            ;;
        pass)
            PASSED+=("{\"check\":\"${check}\",\"message\":\"${message}\"}")
            log_info "${check}: ${message}"
            ;;
    esac
}

add_metric() {
    local key="$1"
    local value="$2"

    for i in "${!METRIC_KEYS[@]}"; do
        if [[ "${METRIC_KEYS[$i]}" == "${key}" ]]; then
            METRIC_VALUES[$i]="${value}"
            return
        fi
    done

    METRIC_KEYS+=("${key}")
    METRIC_VALUES+=("${value}")
}

#------------------------------------------------------------------------------
# MySQL Connection Functions
#------------------------------------------------------------------------------

mysql_exec() {
    local sql="$1"
    local db="${2:-}"
    
    local mysql_opts=(
        "-h${DB_HOST}"
        "-P${DB_PORT}"
        "-u${DB_USER}"
        "--skip-column-names"
        "--silent"
        "--execute=${sql}"
    )
    
    if [[ -n "${db}" ]]; then
        mysql_opts+=("-D${db}")
    fi
    
    mysql "${mysql_opts[@]}" 2>/dev/null
}

mysql_exec_json() {
    local sql="$1"
    local db="${2:-}"
    
    local mysql_opts=(
        "-h${DB_HOST}"
        "-P${DB_PORT}"
        "-u${DB_USER}"
        "--skip-column-names"
        "--silent"
        "--execute=${sql}"
    )
    
    if [[ -n "${db}" ]]; then
        mysql_opts+=("-D${db}")
    fi
    
    mysql "${mysql_opts[@]}" 2>/dev/null || echo "null"
}

test_connection() {
    local timeout=5
    
    if ! command -v mysql &>/dev/null; then
        add_result "error" "mysql_client" "mysql client is not installed"
        return 1
    fi
    
    # Test basic connectivity
    if MYSQL_PWD="${DB_PASS:-}" timeout "${timeout}" bash -c "echo 'SELECT 1' | mysql -h${DB_HOST} -P${DB_PORT} -u${DB_USER} --silent --skip-column-names" &>/dev/null; then
        add_result "pass" "connection" "Successfully connected to MySQL server at ${DB_HOST}:${DB_PORT}"
        return 0
    else
        add_result "error" "connection" "Failed to connect to MySQL server at ${DB_HOST}:${DB_PORT}"
        return 1
    fi
}

check_server_version() {
    local version
    version=$(mysql_exec "SELECT VERSION()" 2>/dev/null) || return
    
    if [[ -n "${version}" ]]; then
        add_result "pass" "server_version" "MySQL server version: ${version}"
        add_metric "server_version" "${version}"
        
        # Check for known vulnerable versions (simplified check)
        if [[ "${version}" =~ ^5\.(5|6|7)\. ]]; then
            add_result "warning" "server_version" "MySQL 5.x versions may have security vulnerabilities - consider upgrading"
        fi
    fi
}

check_server_uptime() {
    local uptime
    uptime=$(mysql_exec "SHOW STATUS LIKE 'Uptime'" 2>/dev/null | awk '{print $2}') || return
    
    if [[ -n "${uptime}" ]] && [[ "${uptime}" =~ ^[0-9]+$ ]]; then
        local days=$((uptime / 86400))
        local hours=$(( (uptime % 86400) / 3600 ))
        add_result "pass" "server_uptime" "Server uptime: ${days}d ${hours}h"
        add_metric "uptime_seconds" "${uptime}"
        
        if [[ ${uptime} -lt 60 ]]; then
            add_result "warning" "server_uptime" "Server recently restarted (less than 1 minute uptime)"
        fi
    fi
}

check_database_exists() {
    if [[ -z "${DB_NAME}" ]]; then
        add_result "warning" "database" "No database name specified for validation"
        return
    fi
    
    local exists
    exists=$(mysql_exec "SELECT SCHEMA_NAME FROM INFORMATION_SCHEMA.SCHEMATA WHERE SCHEMA_NAME = '${DB_NAME}'" 2>/dev/null) || return
    
    if [[ "${exists}" == "${DB_NAME}" ]]; then
        add_result "pass" "database_exists" "Database '${DB_NAME}' exists"
    else
        add_result "error" "database_exists" "Database '${DB_NAME}' does not exist"
    fi
}

check_database_size() {
    if [[ -z "${DB_NAME}" ]]; then
        return
    fi
    
    local size
    size=$(mysql_exec "SELECT ROUND(SUM(data_length + index_length) / 1024 / 1024, 2) AS size_mb FROM information_schema.tables WHERE table_schema = '${DB_NAME}'" 2>/dev/null) || return
    
    if [[ -n "${size}" ]] && [[ "${size}" != "NULL" ]]; then
        add_result "pass" "database_size" "Database size: ${size} MB"
        add_metric "database_size_mb" "${size}"
        
        if (( $(echo "${size} > 10240" | bc -l 2>/dev/null || echo 0) )); then
            add_result "warning" "database_size" "Database size exceeds 10GB - consider archiving old data"
        fi
    fi
}

check_table_count() {
    if [[ -z "${DB_NAME}" ]]; then
        return
    fi
    
    local count
    count=$(mysql_exec "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = '${DB_NAME}'" 2>/dev/null) || return
    
    if [[ -n "${count}" ]] && [[ "${count}" =~ ^[0-9]+$ ]]; then
        add_result "pass" "table_count" "Database has ${count} tables"
        add_metric "table_count" "${count}"
    fi
}

check_user_permissions() {
    # Check if we can query information_schema
    local can_query
    can_query=$(mysql_exec "SELECT COUNT(*) FROM information_schema.tables LIMIT 1" 2>/dev/null) || return
    
    if [[ -n "${can_query}" ]] && [[ "${can_query}" =~ ^[0-9]+$ ]]; then
        add_result "pass" "permissions" "User has sufficient permissions for health checks"
    else
        add_result "warning" "permissions" "User may have limited permissions"
    fi
    
    # Check for specific database permissions
    if [[ -n "${DB_NAME}" ]]; then
        local grants
        grants=$(mysql_exec "SHOW GRANTS" 2>/dev/null) || return
        
        if echo "${grants}" | grep -qi "ALL PRIVILEGES" || echo "${grants}" | grep -qi "${DB_NAME}"; then
            add_result "pass" "database_permissions" "User has permissions on database '${DB_NAME}'"
        else
            add_result "warning" "database_permissions" "Could not verify specific permissions on database '${DB_NAME}'"
        fi
    fi
}

check_connection_status() {
    # Current connections
    local threads_connected
    threads_connected=$(mysql_exec "SHOW STATUS LIKE 'Threads_connected'" 2>/dev/null | awk '{print $2}') || return
    
    # Max connections
    local max_connections
    max_connections=$(mysql_exec "SHOW VARIABLES LIKE 'max_connections'" 2>/dev/null | awk '{print $2}') || return
    
    if [[ -n "${threads_connected}" ]] && [[ -n "${max_connections}" ]]; then
        local usage_percent=$((threads_connected * 100 / max_connections))
        add_result "pass" "connection_pool" "Connections: ${threads_connected}/${max_connections} (${usage_percent}%)"
        add_metric "connections_current" "${threads_connected}"
        add_metric "connections_max" "${max_connections}"
        add_metric "connections_usage_percent" "${usage_percent}"
        
        if [[ ${usage_percent} -gt 80 ]]; then
            add_result "warning" "connection_pool" "Connection usage is high (${usage_percent}%)"
        fi
    fi
    
    # Aborted connections
    local aborted_connects
    aborted_connects=$(mysql_exec "SHOW STATUS LIKE 'Aborted_connects'" 2>/dev/null | awk '{print $2}') || return
    
    if [[ -n "${aborted_connects}" ]] && [[ "${aborted_connects}" =~ ^[0-9]+$ ]]; then
        add_metric "aborted_connects" "${aborted_connects}"
        
        if [[ ${aborted_connects} -gt 100 ]]; then
            add_result "warning" "aborted_connects" "High number of aborted connections: ${aborted_connects}"
        fi
    fi
}

check_innodb_status() {
    # InnoDB buffer pool size
    local buffer_pool_size
    buffer_pool_size=$(mysql_exec "SHOW VARIABLES LIKE 'innodb_buffer_pool_size'" 2>/dev/null | awk '{print $2}') || return
    
    if [[ -n "${buffer_pool_size}" ]]; then
        local buffer_pool_mb=$((buffer_pool_size / 1024 / 1024))
        add_metric "innodb_buffer_pool_mb" "${buffer_pool_mb}"
        add_result "pass" "innodb_buffer" "InnoDB buffer pool: ${buffer_pool_mb} MB"
    fi
    
    # Buffer pool hit rate
    local hit_rate
    hit_rate=$(mysql_exec "SHOW STATUS LIKE 'Innodb_buffer_pool_read%'" 2>/dev/null) || return
    
    if [[ -n "${hit_rate}" ]]; then
        local reads
        reads=$(echo "${hit_rate}" | grep "Innodb_buffer_pool_reads" | awk '{print $2}')
        local requests
        requests=$(echo "${hit_rate}" | grep "Innodb_buffer_pool_read_requests" | awk '{print $2}')
        
        if [[ -n "${reads}" ]] && [[ -n "${requests}" ]] && [[ "${requests}" -gt 0 ]]; then
            local hit_ratio=$((100 - (reads * 100 / requests)))
            add_metric "buffer_pool_hit_ratio" "${hit_ratio}"
            
            if [[ ${hit_ratio} -lt 95 ]]; then
                add_result "warning" "innodb_buffer" "Buffer pool hit ratio is low: ${hit_ratio}%"
            fi
        fi
    fi
}

check_slow_queries() {
    # Slow query log status
    local slow_query_log
    slow_query_log=$(mysql_exec "SHOW VARIABLES LIKE 'slow_query_log'" 2>/dev/null | awk '{print $2}') || return
    
    if [[ "${slow_query_log}" == "ON" ]]; then
        add_result "pass" "slow_query_log" "Slow query log is enabled"
    else
        add_result "warning" "slow_query_log" "Slow query log is not enabled"
    fi
    
    # Long query time
    local long_query_time
    long_query_time=$(mysql_exec "SHOW VARIABLES LIKE 'long_query_time'" 2>/dev/null | awk '{print $2}') || return
    
    if [[ -n "${long_query_time}" ]]; then
        add_metric "long_query_time" "${long_query_time}"
    fi
    
    # Slow queries count
    local slow_queries
    slow_queries=$(mysql_exec "SHOW STATUS LIKE 'Slow_queries'" 2>/dev/null | awk '{print $2}') || return
    
    if [[ -n "${slow_queries}" ]]; then
        add_metric "slow_queries_count" "${slow_queries}"
    fi
}

check_replication_status() {
    # Check if this is a replica
    local slave_status
    slave_status=$(mysql_exec "SHOW SLAVE STATUS\\G" 2>/dev/null) || return
    
    if [[ -n "${slave_status}" ]] && echo "${slave_status}" | grep -q "Slave_IO_State"; then
        local io_running
        io_running=$(echo "${slave_status}" | grep "Slave_IO_Running:" | awk '{print $2}')
        local sql_running
        sql_running=$(echo "${slave_status}" | grep "Slave_SQL_Running:" | awk '{print $2}')
        local seconds_behind
        seconds_behind=$(echo "${slave_status}" | grep "Seconds_Behind_Master:" | awk '{print $2}')
        
        if [[ "${io_running}" == "Yes" ]] && [[ "${sql_running}" == "Yes" ]]; then
            add_result "pass" "replication" "Replication is running (IO: ${io_running}, SQL: ${sql_running})"
            add_metric "replication_seconds_behind" "${seconds_behind:-0}"
            
            if [[ -n "${seconds_behind}" ]] && [[ "${seconds_behind}" != "NULL" ]] && [[ ${seconds_behind} -gt 60 ]]; then
                add_result "warning" "replication_lag" "Replication lag is high: ${seconds_behind} seconds"
            fi
        else
            add_result "error" "replication" "Replication is not running properly (IO: ${io_running}, SQL: ${sql_running})"
        fi
    fi
}

check_disk_space() {
    # Check data directory size (if accessible)
    local data_dir
    data_dir=$(mysql_exec "SHOW VARIABLES LIKE 'datadir'" 2>/dev/null | awk '{print $2}') || return
    
    if [[ -n "${data_dir}" ]] && [[ -d "${data_dir}" ]]; then
        local disk_usage
        disk_usage=$(df -h "${data_dir}" 2>/dev/null | tail -1 | awk '{print $5}' | tr -d '%') || return
        
        if [[ -n "${disk_usage}" ]] && [[ "${disk_usage}" =~ ^[0-9]+$ ]]; then
            add_metric "disk_usage_percent" "${disk_usage}"
            
            if [[ ${disk_usage} -gt 90 ]]; then
                add_result "error" "disk_space" "Disk usage is critical: ${disk_usage}%"
            elif [[ ${disk_usage} -gt 80 ]]; then
                add_result "warning" "disk_space" "Disk usage is high: ${disk_usage}%"
            else
                add_result "pass" "disk_space" "Disk usage: ${disk_usage}%"
            fi
        fi
    fi
}

#------------------------------------------------------------------------------
# JSON Report Generation
#------------------------------------------------------------------------------

generate_json_report() {
    local timestamp
    timestamp=$(date -u +"%Y-%m-%dT%H:%M:%SZ")
    
    local error_count=${#ERRORS[@]}
    local warning_count=${#WARNINGS[@]}
    local passed_count=${#PASSED[@]}
    
    local exit_code=0
    if [[ ${error_count} -gt 0 ]]; then
        exit_code=1
    elif [[ ${warning_count} -gt 0 ]]; then
        exit_code=2
    fi
    
    # Build JSON arrays
    local errors_json="[]"
    local warnings_json="[]"
    local passed_json="[]"
    local metrics_json="{}"
    
    if [[ ${error_count} -gt 0 ]]; then
        errors_json=$(printf '%s\n' "${ERRORS[@]}" | jq -s '.')
    fi
    
    if [[ ${warning_count} -gt 0 ]]; then
        warnings_json=$(printf '%s\n' "${WARNINGS[@]}" | jq -s '.')
    fi
    
    if [[ ${passed_count} -gt 0 ]]; then
        passed_json=$(printf '%s\n' "${PASSED[@]}" | jq -s '.')
    fi
    
    # Build metrics object
    if [[ ${#METRIC_KEYS[@]} -gt 0 ]]; then
        local metrics_arr=()
        for i in "${!METRIC_KEYS[@]}"; do
            metrics_arr+=("\"${METRIC_KEYS[$i]}\": \"${METRIC_VALUES[$i]}\"")
        done
        metrics_json="{ $(IFS=,; echo "${metrics_arr[*]}") }"
        metrics_json=$(echo "${metrics_json}" | jq '.')
    fi
    
    # Generate final report
    local report
    report=$(jq -n \
        --arg timestamp "${timestamp}" \
        --arg host "${DB_HOST}" \
        --arg port "${DB_PORT}" \
        --arg user "${DB_USER}" \
        --arg database "${DB_NAME}" \
        --argjson errors "${errors_json}" \
        --argjson warnings "${warnings_json}" \
        --argjson passed "${passed_json}" \
        --argjson metrics "${metrics_json}" \
        --argjson error_count "${error_count}" \
        --argjson warning_count "${warning_count}" \
        --argjson passed_count "${passed_count}" \
        --argjson exit_code "${exit_code}" \
        '{
            timestamp: $timestamp,
            tool: "mysql-health-check",
            version: "1.0.0",
            config: {
                host: $host,
                port: $port,
                user: $user,
                database: $database
            },
            summary: {
                total_checks: ($error_count + $warning_count + $passed_count),
                passed: $passed_count,
                warnings: $warning_count,
                errors: $error_count,
                exit_code: $exit_code
            },
            metrics: $metrics,
            results: {
                errors: $errors,
                warnings: $warnings,
                passed: $passed
            }
        }')
    
    echo "${report}"
}

#------------------------------------------------------------------------------
# Main Execution
#------------------------------------------------------------------------------

parse_args() {
    while [[ $# -gt 0 ]]; do
        case "$1" in
            -h|--help)
                print_usage
                exit 0
                ;;
            -H|--host)
                DB_HOST="$2"
                shift 2
                ;;
            -P|--port)
                DB_PORT="$2"
                shift 2
                ;;
            -u|--user)
                DB_USER="$2"
                shift 2
                ;;
            -p|--password)
                DB_PASS="$2"
                shift 2
                ;;
            -d|--database)
                DB_NAME="$2"
                shift 2
                ;;
            -o|--output)
                OUTPUT_FILE="$2"
                shift 2
                ;;
            -q|--quiet)
                QUIET=true
                shift
                ;;
            *)
                echo "Unknown option: $1" >&2
                print_usage
                exit 1
                ;;
        esac
    done
}

main() {
    parse_args "$@"
    
    # Check for required tools
    if ! command -v mysql &>/dev/null; then
        echo "Error: mysql client is required but not installed" >&2
        exit 1
    fi
    
    if ! command -v jq &>/dev/null; then
        echo "Error: jq is required but not installed" >&2
        exit 1
    fi
    
    # Validate required parameters
    if [[ -z "${DB_USER}" ]]; then
        echo "Error: MySQL user is required (set DB_USERNAME env or use -u)" >&2
        exit 1
    fi
    
    # Run health checks
    if test_connection; then
        check_server_version
        check_server_uptime
        check_database_exists
        check_database_size
        check_table_count
        check_user_permissions
        check_connection_status
        check_innodb_status
        check_slow_queries
        check_replication_status
        check_disk_space
    fi
    
    # Generate report
    local report
    report=$(generate_json_report)
    
    # Output report
    if [[ -n "${OUTPUT_FILE}" ]]; then
        echo "${report}" > "${OUTPUT_FILE}"
        [[ "${QUIET}" == "false" ]] && echo "Report written to: ${OUTPUT_FILE}"
    else
        echo "${report}"
    fi
    
    # Return appropriate exit code
    local exit_code
    exit_code=$(echo "${report}" | jq -r '.summary.exit_code')
    exit "${exit_code}"
}

main "$@"
