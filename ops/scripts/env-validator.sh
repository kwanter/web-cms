#!/usr/bin/env bash
#
# env-validator.sh - Environment Variable Validator
#
# Validates all required environment variables, checks for security
# misconfigurations, and validates MySQL connection parameters.
#
# Exit codes:
#   0 - All checks passed
#   1 - Critical failures found
#   2 - Warnings found (no critical failures)
#
# Usage:
#   ./env-validator.sh [OPTIONS]
#
# Options:
#   -h, --help          Show this help message
#   -e, --env-file FILE Path to .env file (default: .env in project root)
#   -q, --quiet         Suppress stdout output (still writes to stderr on errors)
#   -o, --output FILE   Write JSON report to file
#
# Examples:
#   ./env-validator.sh
#   ./env-validator.sh -e /path/to/.env -o report.json
#

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
readonly SCRIPT_DIR
PROJECT_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"
readonly PROJECT_ROOT
SCRIPT_NAME="$(basename "${BASH_SOURCE[0]}")"
readonly SCRIPT_NAME
readonly VERSION="1.0.0"

# Default options
ENV_FILE="${PROJECT_ROOT}/.env"
QUIET=false
OUTPUT_FILE=""

# Colors for terminal output
readonly RED='\033[0;31m'
readonly GREEN='\033[0;32m'
readonly YELLOW='\033[0;33m'
readonly NC='\033[0m' # No Color

# Result tracking
declare -a ERRORS=()
declare -a WARNINGS=()
declare -a PASSED=()

#------------------------------------------------------------------------------
# Utility Functions
#------------------------------------------------------------------------------

print_usage() {
    cat << EOF
${SCRIPT_NAME} v${VERSION} - Environment Variable Validator

USAGE:
    ${SCRIPT_NAME} [OPTIONS]

OPTIONS:
    -h, --help          Show this help message
    -e, --env-file FILE Path to .env file (default: ${PROJECT_ROOT}/.env)
    -q, --quiet         Suppress stdout output
    -o, --output FILE   Write JSON report to file

EXIT CODES:
    0 - All checks passed
    1 - Critical failures found
    2 - Warnings found (no critical failures)

EXAMPLES:
    ${SCRIPT_NAME}
    ${SCRIPT_NAME} -e /path/to/.env -o report.json
    ${SCRIPT_NAME} --quiet --output /var/log/env-report.json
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

escape_json_string() {
    local str="$1"
    str="${str//\\/\\\\}"
    str="${str//\"/\\\"}"
    str="${str//$'\n'/\\n}"
    str="${str//$'\r'/\\r}"
    str="${str//$'\t'/\\t}"
    echo "${str}"
}

#------------------------------------------------------------------------------
# Environment File Loading
#------------------------------------------------------------------------------

check_env_file() {
    if [[ ! -f "${ENV_FILE}" ]]; then
        add_result "error" "env_file" "Environment file not found: ${ENV_FILE}"
        return 1
    fi
    
    if [[ ! -r "${ENV_FILE}" ]]; then
        add_result "error" "env_file" "Environment file not readable: ${ENV_FILE}"
        return 1
    fi
    
    # Check file permissions (should not be world-readable).
    # NOTE: `stat -f` means different things on BSD (format flag) vs GNU
    # (filesystem mode), so probe explicitly. A naive `stat -f ... || stat
    # -c ...` fallback chain can capture multi-line default output (starting
    # with "  File: ...") into $perms on Linux, which then breaks the
    # arithmetic test below under `set -u` (CI 2026-09-19).
    local perms="unknown"
    if stat --version >/dev/null 2>&1; then
        perms=$(stat -c "%a" "${ENV_FILE}" 2>/dev/null || echo "unknown")
    else
        perms=$(stat -f "%Lp" "${ENV_FILE}" 2>/dev/null || echo "unknown")
    fi
    if [[ "$perms" =~ ^[0-7]+$ ]] && (( 8#$perms & 004 )); then
        add_result "warning" "env_permissions" "Environment file is world-readable (permissions: ${perms})"
    else
        add_result "pass" "env_permissions" "Environment file has secure permissions"
    fi
    
    # Load allowlisted variables WITHOUT executing the file (see load_env_file).
    # Includes every var in validate_security_settings' sensitive_vars list so
    # third-party credentials configured only in this .env are still reported.
    load_env_file "${ENV_FILE}" \
        APP_NAME APP_ENV APP_KEY APP_URL APP_DEBUG APP_DEBUG_LEVEL \
        DB_HOST DB_PORT DB_DATABASE DB_USERNAME DB_PASSWORD \
        MAIL_MAILER MAIL_HOST MAIL_PORT MAIL_ENCRYPTION \
        CACHE_DRIVER CACHE_PREFIX CACHE_STORE \
        SESSION_DRIVER SESSION_LIFETIME QUEUE_CONNECTION \
        REDIS_HOST CORS_ALLOWED_ORIGINS ADMIN_PATH \
        AWS_ACCESS_KEY_ID AWS_SECRET_ACCESS_KEY STRIPE_KEY STRIPE_SECRET \
        PAYPAL_CLIENT_ID PAYPAL_CLIENT_SECRET GITHUB_TOKEN SLACK_WEBHOOK_URL
    
    return 0
}

#------------------------------------------------------------------------------
# Load allowlisted KEY=VALUE pairs from the env file WITHOUT executing it.
# Quotes are stripped; trailing `# comment`s are stripped from unquoted
# values only (a `#` inside quotes is part of the value); values are never
# shell-expanded.
#------------------------------------------------------------------------------
load_env_file() {
    local file="$1"
    shift
    local key raw value inner parsed escaped char

    for key in "$@"; do
        raw="$(grep -E "^[[:space:]]*${key}=" "${file}" 2>/dev/null | tail -n 1 || true)"

        if [[ -z "${raw}" ]]; then
            # Key absent from the .env file: leave it untouched instead of
            # exporting an empty value, so a pre-existing exported value from
            # the invoking environment is not wiped out.
            continue
        fi

        value="${raw#*=}"

        if [[ "${value}" == \"* ]]; then
            # Double-quoted: scan for the closing quote so an escaped
            # quote (\") stays part of the value instead of truncating
            # it. Also drops a trailing `# comment` without treating a
            # `#` inside the quotes as a comment. `\\` collapses to a
            # single backslash; other backslashes pass through literally.
            inner="${value#\"}"
            parsed=""
            escaped=false
            while [[ -n "${inner}" ]]; do
                char="${inner:0:1}"
                inner="${inner:1}"
                if [[ "${escaped}" == "true" ]]; then
                    parsed+="${char}"
                    escaped=false
                elif [[ "${char}" == "\\" ]] && [[ "${inner:0:1}" == '"' || "${inner:0:1}" == "\\" ]]; then
                    escaped=true
                elif [[ "${char}" == '"' ]]; then
                    break
                else
                    parsed+="${char}"
                fi
            done
            value="${parsed}"
        elif [[ "${value}" == \'* ]]; then
            value="${value#\'}"
            value="${value%%\'*}"
        else
            # Unquoted: a `#` preceded by whitespace starts a trailing
            # comment; strip it and any resulting trailing whitespace.
            value="${value%%[[:space:]]#*}"
            value="${value%"${value##*[![:space:]]}"}"
        fi

        printf -v "${key}" '%s' "${value}"
        # Export via name; ${key?} is the shellcheck-safe dynamic form.
        export "${key?}"
    done
}

#------------------------------------------------------------------------------
# Validation Functions
#------------------------------------------------------------------------------

validate_required_vars() {
    local required_vars=(
        "APP_NAME"
        "APP_ENV"
        "APP_KEY"
        "APP_URL"
        "DB_HOST"
        "DB_PORT"
        "DB_DATABASE"
        "DB_USERNAME"
        "DB_PASSWORD"
    )
    
    for var in "${required_vars[@]}"; do
        if [[ -z "${!var:-}" ]]; then
            add_result "error" "required_var" "${var} is not set"
        else
            add_result "pass" "required_var" "${var} is set"
        fi
    done
}

validate_app_env() {
    local valid_envs=("local" "development" "staging" "production" "testing")
    local current_env="${APP_ENV:-}"
    
    if [[ -z "${current_env}" ]]; then
        return
    fi
    
    local valid=false
    for env in "${valid_envs[@]}"; do
        if [[ "${current_env}" == "${env}" ]]; then
            valid=true
            break
        fi
    done
    
    if [[ "${valid}" == "true" ]]; then
        add_result "pass" "app_env" "APP_ENV is valid: ${current_env}"
    else
        add_result "warning" "app_env" "APP_ENV has non-standard value: ${current_env}"
    fi
}

validate_app_key() {
    local key="${APP_KEY:-}"
    
    if [[ -z "${key}" ]]; then
        return
    fi
    
    # Laravel APP_KEY should start with "base64:"
    if [[ "${key}" != base64:* ]]; then
        add_result "warning" "app_key" "APP_KEY does not appear to be base64 encoded"
    elif [[ ${#key} -lt 40 ]]; then
        add_result "warning" "app_key" "APP_KEY appears too short"
    else
        add_result "pass" "app_key" "APP_KEY format is valid"
    fi
}

validate_app_url() {
    local url="${APP_URL:-}"
    
    if [[ -z "${url}" ]]; then
        return
    fi
    
    if [[ "${url}" =~ ^https?:// ]]; then
        add_result "pass" "app_url" "APP_URL has valid format"
        
        # Warn about http in production
        if [[ "${APP_ENV:-}" == "production" ]] && [[ "${url}" =~ ^http: ]]; then
            add_result "warning" "app_url_ssl" "APP_URL uses HTTP in production environment"
        fi
    else
        add_result "error" "app_url" "APP_URL has invalid format: ${url}"
    fi
}

validate_debug_settings() {
    local debug="${APP_DEBUG:-}"
    
    # Check APP_DEBUG
    if [[ -z "${debug}" ]]; then
        add_result "warning" "app_debug" "APP_DEBUG is not set"
    elif [[ "${APP_ENV:-}" == "production" ]] && [[ "${debug}" == "true" ]]; then
        add_result "error" "app_debug" "APP_DEBUG is enabled in production"
    else
        add_result "pass" "app_debug" "APP_DEBUG is appropriately configured"
    fi
}

validate_mysql_config() {
    local host="${DB_HOST:-}"
    local port="${DB_PORT:-}"
    local database="${DB_DATABASE:-}"
    local password="${DB_PASSWORD:-}"
    
    # Validate host
    if [[ -n "${host}" ]]; then
        if [[ "${host}" == "localhost" ]] || [[ "${host}" == "127.0.0.1" ]]; then
            add_result "pass" "db_host" "Database host is local"
        elif [[ "${host}" =~ ^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
            add_result "pass" "db_host" "Database host is IP address"
        elif [[ "${host}" =~ ^[a-zA-Z0-9.-]+$ ]]; then
            add_result "pass" "db_host" "Database host is hostname"
        else
            add_result "warning" "db_host" "Database host format is unusual"
        fi
    fi
    
    # Validate port
    if [[ -n "${port}" ]]; then
        if [[ "${port}" =~ ^[0-9]+$ ]] && [[ "${port}" -ge 1 ]] && [[ "${port}" -le 65535 ]]; then
            add_result "pass" "db_port" "Database port is valid: ${port}"
        else
            add_result "error" "db_port" "Database port is invalid: ${port}"
        fi
    fi
    
    # Validate database name
    if [[ -n "${database}" ]]; then
        if [[ "${database}" =~ ^[a-zA-Z0-9_]+$ ]]; then
            add_result "pass" "db_database" "Database name format is valid"
        else
            add_result "warning" "db_database" "Database name contains special characters"
        fi
    fi
    
    # Check for weak passwords
    if [[ -n "${password}" ]]; then
        if [[ ${#password} -lt 8 ]]; then
            add_result "warning" "db_password" "Database password is shorter than 8 characters"
        elif [[ "${password}" == "password" ]] || [[ "${password}" == "secret" ]] || [[ "${password}" == "123456" ]]; then
            add_result "error" "db_password" "Database password is too weak"
        else
            add_result "pass" "db_password" "Database password meets minimum requirements"
        fi
    fi
}

validate_cache_config() {
    # Laravel 11+ renamed CACHE_DRIVER → CACHE_STORE. Prefer the new name and
    # accept the legacy alias so older deployments still validate.
    local cache_store="${CACHE_STORE:-${CACHE_DRIVER:-}}"
    local redis_host="${REDIS_HOST:-}"

    if [[ -n "${cache_store}" ]]; then
        local valid_stores=("file" "database" "apc" "memcached" "redis" "dynamodb" "array")
        local valid=false
        for store in "${valid_stores[@]}"; do
            if [[ "${cache_store}" == "${store}" ]]; then
                valid=true
                break
            fi
        done

        if [[ "${valid}" == "true" ]]; then
            add_result "pass" "cache_store" "Cache store is valid: ${cache_store}"
        else
            add_result "warning" "cache_store" "Cache store may be invalid: ${cache_store}"
        fi
    fi

    # Check Redis configuration if using Redis
    if [[ "${cache_store}" == "redis" ]] && [[ -z "${redis_host}" ]]; then
        add_result "warning" "redis_config" "Redis cache store selected but REDIS_HOST not set"
    fi
}

validate_queue_config() {
    local queue_connection="${QUEUE_CONNECTION:-}"
    
    if [[ -n "${queue_connection}" ]]; then
        local valid_connections=("sync" "database" "beanstalkd" "sqs" "redis")
        local valid=false
        for conn in "${valid_connections[@]}"; do
            if [[ "${queue_connection}" == "${conn}" ]]; then
                valid=true
                break
            fi
        done
        
        if [[ "${valid}" == "true" ]]; then
            add_result "pass" "queue_connection" "Queue connection is valid: ${queue_connection}"
        else
            add_result "warning" "queue_connection" "Queue connection may be invalid: ${queue_connection}"
        fi
    fi
}

validate_session_config() {
    local session_driver="${SESSION_DRIVER:-}"
    local session_lifetime="${SESSION_LIFETIME:-}"
    
    if [[ -n "${session_driver}" ]]; then
        local valid_drivers=("file" "cookie" "database" "apc" "memcached" "redis" "dynamodb" "array")
        local valid=false
        for driver in "${valid_drivers[@]}"; do
            if [[ "${session_driver}" == "${driver}" ]]; then
                valid=true
                break
            fi
        done
        
        if [[ "${valid}" == "true" ]]; then
            add_result "pass" "session_driver" "Session driver is valid: ${session_driver}"
        else
            add_result "warning" "session_driver" "Session driver may be invalid: ${session_driver}"
        fi
    fi
    
    if [[ -n "${session_lifetime}" ]]; then
        if [[ "${session_lifetime}" =~ ^[0-9]+$ ]]; then
            if [[ "${session_lifetime}" -gt 4320 ]]; then
                add_result "warning" "session_lifetime" "Session lifetime exceeds 3 days (${session_lifetime} minutes)"
            else
                add_result "pass" "session_lifetime" "Session lifetime is reasonable"
            fi
        fi
    fi
}

validate_mail_config() {
    local mailer="${MAIL_MAILER:-}"
    local host="${MAIL_HOST:-}"
    local port="${MAIL_PORT:-}"
    local encryption="${MAIL_ENCRYPTION:-}"
    
    if [[ -n "${mailer}" ]]; then
        local valid_mailers=("smtp" "sendmail" "mailgun" "ses" "postmark" "log" "array")
        local valid=false
        for m in "${valid_mailers[@]}"; do
            if [[ "${mailer}" == "${m}" ]]; then
                valid=true
                break
            fi
        done
        
        if [[ "${valid}" == "true" ]]; then
            add_result "pass" "mail_mailer" "Mail driver is valid: ${mailer}"
        else
            add_result "warning" "mail_mailer" "Mail driver may be invalid: ${mailer}"
        fi
    fi
    
    # Validate SMTP settings if using SMTP
    if [[ "${mailer}" == "smtp" ]]; then
        if [[ -n "${port}" ]] && [[ ! "${port}" =~ ^[0-9]+$ ]]; then
            add_result "error" "mail_port" "Mail port is invalid: ${port}"
        fi
        
        if [[ -n "${encryption}" ]] && [[ "${encryption}" != "tls" ]] && [[ "${encryption}" != "ssl" ]] && [[ "${encryption}" != "null" ]]; then
            add_result "warning" "mail_encryption" "Mail encryption has unusual value: ${encryption}"
        fi
    fi
}

validate_security_settings() {
    # Check for exposed admin URLs
    local admin_path="${ADMIN_PATH:-}"
    if [[ -n "${admin_path}" ]] && [[ "${admin_path}" == "admin" ]]; then
        add_result "warning" "admin_path" "Admin path uses default value 'admin'"
    fi
    
    # Check CORS settings
    local cors_allowed_origins="${CORS_ALLOWED_ORIGINS:-}"
    if [[ -n "${cors_allowed_origins}" ]]; then
        if [[ "${cors_allowed_origins}" == "*" ]]; then
            if [[ "${APP_ENV:-}" == "production" ]]; then
                add_result "error" "cors_origins" "CORS allows all origins in production"
            else
                add_result "warning" "cors_origins" "CORS allows all origins"
            fi
        else
            add_result "pass" "cors_origins" "CORS origins are restricted"
        fi
    fi
    
    # Check for sensitive values in plaintext
    local sensitive_vars=(
        "AWS_ACCESS_KEY_ID"
        "AWS_SECRET_ACCESS_KEY"
        "STRIPE_KEY"
        "STRIPE_SECRET"
        "PAYPAL_CLIENT_ID"
        "PAYPAL_CLIENT_SECRET"
        "GITHUB_TOKEN"
        "SLACK_WEBHOOK_URL"
    )
    
    for var in "${sensitive_vars[@]}"; do
        if [[ -n "${!var:-}" ]]; then
            add_result "pass" "third_party_config" "${var} is configured"
        fi
    done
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
    
    if [[ ${error_count} -gt 0 ]]; then
        errors_json=$(printf '%s\n' "${ERRORS[@]}" | jq -s '.')
    fi
    
    if [[ ${warning_count} -gt 0 ]]; then
        warnings_json=$(printf '%s\n' "${WARNINGS[@]}" | jq -s '.')
    fi
    
    if [[ ${passed_count} -gt 0 ]]; then
        passed_json=$(printf '%s\n' "${PASSED[@]}" | jq -s '.')
    fi
    
    # Generate final report
    local report
    report=$(jq -n \
        --arg timestamp "${timestamp}" \
        --arg env_file "${ENV_FILE}" \
        --argjson errors "${errors_json}" \
        --argjson warnings "${warnings_json}" \
        --argjson passed "${passed_json}" \
        --argjson error_count "${error_count}" \
        --argjson warning_count "${warning_count}" \
        --argjson passed_count "${passed_count}" \
        --argjson exit_code "${exit_code}" \
        '{
            timestamp: $timestamp,
            tool: "env-validator",
            version: "1.0.0",
            config: {
                env_file: $env_file
            },
            summary: {
                total_checks: ($error_count + $warning_count + $passed_count),
                passed: $passed_count,
                warnings: $warning_count,
                errors: $error_count,
                exit_code: $exit_code
            },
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
            -e|--env-file)
                ENV_FILE="$2"
                shift 2
                ;;
            -q|--quiet)
                QUIET=true
                shift
                ;;
            -o|--output)
                OUTPUT_FILE="$2"
                shift 2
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
    if ! command -v jq &>/dev/null; then
        echo "Error: jq is required but not installed" >&2
        exit 1
    fi
    
    # Check and load the environment file
    check_env_file
    
    # Run all validations
    validate_required_vars
    validate_app_env
    validate_app_key
    validate_app_url
    validate_debug_settings
    validate_mysql_config
    validate_cache_config
    validate_queue_config
    validate_session_config
    validate_mail_config
    validate_security_settings
    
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
