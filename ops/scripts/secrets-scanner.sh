#!/usr/bin/env bash
#
# secrets-scanner.sh - Security Secrets Scanner
#
# Scans codebase for hardcoded secrets, API keys, passwords, and tokens.
# Validates .gitignore coverage for sensitive files.
#
# Exit codes:
#   0 - No secrets found
#   1 - Potential secrets found
#   2 - Scan errors occurred
#
# Usage:
#   ./secrets-scanner.sh [OPTIONS]
#
# Options:
#   -h, --help              Show this help message
#   -p, --path PATH         Path to scan (default: project root)
#   -e, --exclude PATTERN   Additional exclude patterns (can be used multiple times)
#   -o, --output FILE       Write JSON report to file
#   -q, --quiet             Suppress stdout output
#   -s, --severity LEVEL    Minimum severity to report: critical, high, medium, low (default: low)
#   --max-severity          Exit with code based on max severity found
#
# Examples:
#   ./secrets-scanner.sh
#   ./secrets-scanner.sh -p ./src -o report.json
#   ./secrets-scanner.sh --severity high --max-severity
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
SCAN_PATH="${PROJECT_ROOT}"
OUTPUT_FILE=""
QUIET=false
MIN_SEVERITY="low"
MAX_SEVERITY_MODE=false
declare -a EXTRA_EXCLUDES=()

# Colors for terminal output
readonly RED='\033[0;31m'
readonly YELLOW='\033[0;33m'
readonly BLUE='\033[0;34m'
readonly NC='\033[0m'

# Result tracking
declare -a FINDINGS=()
declare -a GITIGNORE_ISSUES=()

# Severity counters
CRITICAL_COUNT=0
HIGH_COUNT=0
MEDIUM_COUNT=0
LOW_COUNT=0

# Severity order for comparison (higher = more severe)
severity_order() {
    case "$1" in
        critical) echo 4 ;;
        high)     echo 3 ;;
        medium)   echo 2 ;;
        low|*)    echo 1 ;;
    esac
}

# Increment severity counter
increment_severity() {
    case "$1" in
        critical) CRITICAL_COUNT=$((CRITICAL_COUNT + 1)) ;;
        high)     HIGH_COUNT=$((HIGH_COUNT + 1)) ;;
        medium)   MEDIUM_COUNT=$((MEDIUM_COUNT + 1)) ;;
        low)      LOW_COUNT=$((LOW_COUNT + 1)) ;;
    esac
}

# Get severity count
get_severity_count() {
    case "$1" in
        critical) echo "${CRITICAL_COUNT}" ;;
        high)     echo "${HIGH_COUNT}" ;;
        medium)   echo "${MEDIUM_COUNT}" ;;
        low)      echo "${LOW_COUNT}" ;;
    esac
}

#------------------------------------------------------------------------------
# Utility Functions
#------------------------------------------------------------------------------

print_usage() {
    cat << EOF
${SCRIPT_NAME} v${VERSION} - Security Secrets Scanner

USAGE:
    ${SCRIPT_NAME} [OPTIONS]

OPTIONS:
    -h, --help              Show this help message
    -p, --path PATH         Path to scan (default: ${PROJECT_ROOT})
    -e, --exclude PATTERN   Additional exclude patterns (can be used multiple times)
    -o, --output FILE       Write JSON report to file
    -q, --quiet             Suppress stdout output
    -s, --severity LEVEL    Minimum severity to report: critical, high, medium, low (default: low)
    --max-severity          Exit with code based on max severity found

EXIT CODES:
    0 - No secrets found
    1 - Potential secrets found
    2 - Scan errors occurred

EXAMPLES:
    ${SCRIPT_NAME}
    ${SCRIPT_NAME} -p ./src -o report.json
    ${SCRIPT_NAME} --severity high --max-severity

REQUIREMENTS:
    - ripgrep (rg) must be installed
    - jq must be installed for JSON output
EOF
}

log_info() {
    [[ "${QUIET}" == "true" ]] && return
    echo -e "${BLUE}[INFO]${NC} $1"
}

log_finding() {
    local severity="$1"
    local message="$2"
    
    case "${severity}" in
        critical)
            echo -e "${RED}[CRITICAL]${NC} $message" >&2
            ;;
        high)
            echo -e "${RED}[HIGH]${NC} $message" >&2
            ;;
        medium)
            echo -e "${YELLOW}[MEDIUM]${NC} $message" >&2
            ;;
        low)
            echo -e "${BLUE}[LOW]${NC} $message"
            ;;
    esac
}

add_finding() {
    local severity="$1"
    local file="$2"
    local line="$3"
    local type="$4"
    local match="$5"
    local description="$6"
    
    # Check severity threshold
    local severity_num
    local min_num
    severity_num=$(severity_order "${severity}")
    min_num=$(severity_order "${MIN_SEVERITY}")
    
    if [[ ${severity_num} -lt ${min_num} ]]; then
        return
    fi
    
    # Sanitize match for JSON
    match=$(echo "${match}" | head -c 100 | sed 's/"/\\"/g' | tr -d '\n\r')
    
    local finding
    finding=$(jq -n \
        --arg severity "${severity}" \
        --arg file "${file}" \
        --arg line "${line}" \
        --arg type "${type}" \
        --arg match "${match}" \
        --arg description "${description}" \
        '{
            severity: $severity,
            file: $file,
            line: ($line | tonumber),
            type: $type,
            match: $match,
            description: $description
        }')
    
    FINDINGS+=("${finding}")
    increment_severity "${severity}"
    
    log_finding "${severity}" "[${type}] ${file}:${line} - ${description}"
}

#------------------------------------------------------------------------------
# Secret Pattern Definitions
#------------------------------------------------------------------------------

scan_for_aws_keys() {
    log_info "Scanning for AWS keys..."
    
    # AWS Access Key ID
    while IFS= read -r line; do
        if [[ -n "${line}" ]]; then
            local file
            local linenum
            local match
            file=$(echo "${line}" | cut -d: -f1)
            linenum=$(echo "${line}" | cut -d: -f2)
            match=$(echo "${line}" | cut -d: -f3-)
            add_finding "critical" "${file}" "${linenum}" "aws_access_key" "${match}" "AWS Access Key ID detected"
        fi
    done < <(rg -n --no-heading --hidden \
        '(?i)(aws_access_key_id|aws\.access\.key)[[:space:]]*[:=][[:space:]]*["'"'"']?[A-Z0-9]{20}["'"'"']?' \
        "${SCAN_PATH}" 2>/dev/null || true)
    
    # AWS Secret Access Key
    while IFS= read -r line; do
        if [[ -n "${line}" ]]; then
            local file
            local linenum
            local match
            file=$(echo "${line}" | cut -d: -f1)
            linenum=$(echo "${line}" | cut -d: -f2)
            match=$(echo "${line}" | cut -d: -f3-)
            add_finding "critical" "${file}" "${linenum}" "aws_secret_key" "${match}" "AWS Secret Access Key detected"
        fi
    done < <(rg -n --no-heading --hidden \
        '(?i)(aws_secret_access_key|aws\.secret\.key)[[:space:]]*[:=][[:space:]]*["'"'"']?[A-Za-z0-9/+=]{40}["'"'"']?' \
        "${SCAN_PATH}" 2>/dev/null || true)
}

scan_for_github_tokens() {
    log_info "Scanning for GitHub tokens..."
    
    while IFS= read -r line; do
        if [[ -n "${line}" ]]; then
            local file
            local linenum
            local match
            file=$(echo "${line}" | cut -d: -f1)
            linenum=$(echo "${line}" | cut -d: -f2)
            match=$(echo "${line}" | cut -d: -f3-)
            add_finding "critical" "${file}" "${linenum}" "github_token" "${match}" "GitHub token detected"
        fi
    done < <(rg -n --no-heading --hidden \
        '(?i)(github[_\-]?token|gh[_\-]?token)[[:space:]]*[:=][[:space:]]*["'"'"']?[a-z0-9_]{35,40}["'"'"']?' \
        "${SCAN_PATH}" 2>/dev/null || true)
    
    # GitHub Personal Access Token (ghp_)
    while IFS= read -r line; do
        if [[ -n "${line}" ]]; then
            local file
            local linenum
            local match
            file=$(echo "${line}" | cut -d: -f1)
            linenum=$(echo "${line}" | cut -d: -f2)
            match=$(echo "${line}" | cut -d: -f3-)
            add_finding "critical" "${file}" "${linenum}" "github_pat" "${match}" "GitHub Personal Access Token detected"
        fi
    done < <(rg -n --no-heading --hidden \
        'ghp_[a-zA-Z0-9]{36}' \
        "${SCAN_PATH}" 2>/dev/null || true)
}

scan_for_stripe_keys() {
    log_info "Scanning for Stripe keys..."
    
    # Stripe Secret Key
    while IFS= read -r line; do
        if [[ -n "${line}" ]]; then
            local file
            local linenum
            local match
            file=$(echo "${line}" | cut -d: -f1)
            linenum=$(echo "${line}" | cut -d: -f2)
            match=$(echo "${line}" | cut -d: -f3-)
            add_finding "critical" "${file}" "${linenum}" "stripe_secret" "${match}" "Stripe secret key detected"
        fi
    done < <(rg -n --no-heading --hidden \
        'sk_live_[a-zA-Z0-9]{24,}' \
        "${SCAN_PATH}" 2>/dev/null || true)
    
    # Stripe Publishable Key (lower severity)
    while IFS= read -r line; do
        if [[ -n "${line}" ]]; then
            local file
            local linenum
            local match
            file=$(echo "${line}" | cut -d: -f1)
            linenum=$(echo "${line}" | cut -d: -f2)
            match=$(echo "${line}" | cut -d: -f3-)
            add_finding "medium" "${file}" "${linenum}" "stripe_publishable" "${match}" "Stripe publishable key in code"
        fi
    done < <(rg -n --no-heading --hidden \
        'pk_live_[a-zA-Z0-9]{24,}' \
        "${SCAN_PATH}" 2>/dev/null || true)
}

scan_for_jwt_secrets() {
    log_info "Scanning for JWT secrets..."
    
    while IFS= read -r line; do
        if [[ -n "${line}" ]]; then
            local file
            local linenum
            local match
            file=$(echo "${line}" | cut -d: -f1)
            linenum=$(echo "${line}" | cut -d: -f2)
            match=$(echo "${line}" | cut -d: -f3-)
            add_finding "high" "${file}" "${linenum}" "jwt_secret" "${match}" "JWT secret detected"
        fi
    done < <(rg -n --no-heading --hidden \
        '(?i)(jwt[_\-]?secret|jwt[_\-]?key)[[:space:]]*[:=][[:space:]]*["'"'"']?[a-zA-Z0-9+/=]{16,}["'"'"']?' \
        "${SCAN_PATH}" 2>/dev/null || true)
}

scan_for_database_passwords() {
    log_info "Scanning for database credentials..."
    
    # Database passwords in connection strings
    while IFS= read -r line; do
        if [[ -n "${line}" ]]; then
            local file
            local linenum
            local match
            file=$(echo "${line}" | cut -d: -f1)
            linenum=$(echo "${line}" | cut -d: -f2)
            match=$(echo "${line}" | cut -d: -f3-)
            add_finding "high" "${file}" "${linenum}" "db_password" "${match}" "Database password in connection string"
        fi
    done < <(rg -n --no-heading --hidden \
        '(?i)(mysql|postgres|mongodb|redis)://[^:]+:[^@"'"'"']+@' \
        "${SCAN_PATH}" 2>/dev/null || true)
    
    # DB_PASSWORD assignments
    while IFS= read -r line; do
        if [[ -n "${line}" ]]; then
            local file
            local linenum
            local match
            file=$(echo "${line}" | cut -d: -f1)
            linenum=$(echo "${line}" | cut -d: -f2)
            match=$(echo "${line}" | cut -d: -f3-)
            
            # Skip .env files (expected to have passwords)
            if [[ "${file}" =~ \.env$ ]] || [[ "${file}" =~ \.env\. ]]; then
                continue
            fi
            
            add_finding "high" "${file}" "${linenum}" "db_password" "${match}" "Database password hardcoded"
        fi
    done < <(rg -n --no-heading --hidden \
        '(?i)(db_password|database_password|mysql_password|postgres_password)[[:space:]]*[:=][[:space:]]*["'"'"']?[^"'"'"' ]{8,}["'"'"']?' \
        "${SCAN_PATH}" 2>/dev/null || true)
}

scan_for_api_keys() {
    log_info "Scanning for API keys..."
    
    # Generic API key patterns
    while IFS= read -r line; do
        if [[ -n "${line}" ]]; then
            local file
            local linenum
            local match
            file=$(echo "${line}" | cut -d: -f1)
            linenum=$(echo "${line}" | cut -d: -f2)
            match=$(echo "${line}" | cut -d: -f3-)
            
            # Skip .env files
            if [[ "${file}" =~ \.env$ ]] || [[ "${file}" =~ \.env\. ]]; then
                continue
            fi
            
            add_finding "medium" "${file}" "${linenum}" "api_key" "${match}" "API key detected"
        fi
    done < <(rg -n --no-heading --hidden \
        '(?i)(api[_\-]?key|apikey)[[:space:]]*[:=][[:space:]]*["'"'"']?[a-zA-Z0-9_\-]{20,}["'"'"']?' \
        "${SCAN_PATH}" 2>/dev/null || true)
    
    # Private keys
    while IFS= read -r line; do
        if [[ -n "${line}" ]]; then
            local file
            local linenum
            local match
            file=$(echo "${line}" | cut -d: -f1)
            linenum=$(echo "${line}" | cut -d: -f2)
            match=$(echo "${line}" | cut -d: -f3-)
            add_finding "critical" "${file}" "${linenum}" "private_key" "${match}" "Private key detected"
        fi
    done < <(rg -n --no-heading --hidden \
        '-----BEGIN (RSA |DSA |EC |OPENSSH )?PRIVATE KEY-----' \
        "${SCAN_PATH}" 2>/dev/null || true)
}

scan_for_passwords() {
    log_info "Scanning for hardcoded passwords..."
    
    while IFS= read -r line; do
        if [[ -n "${line}" ]]; then
            local file
            local linenum
            local match
            file=$(echo "${line}" | cut -d: -f1)
            linenum=$(echo "${line}" | cut -d: -f2)
            match=$(echo "${line}" | cut -d: -f3-)
            
            # Skip .env and config files
            if [[ "${file}" =~ \.env$ ]] || [[ "${file}" =~ \.env\. ]] || [[ "${file}" =~ config\. ]]; then
                continue
            fi
            
            # Skip test files
            if [[ "${file}" =~ test ]] || [[ "${file}" =~ spec ]]; then
                add_finding "low" "${file}" "${linenum}" "password" "${match}" "Password in test file (verify it's test data)"
                continue
            fi
            
            add_finding "high" "${file}" "${linenum}" "password" "${match}" "Hardcoded password detected"
        fi
    done < <(rg -n --no-heading --hidden \
        '(?i)(password|passwd|pwd)[[:space:]]*[:=][[:space:]]*["'"'"'][^"'"'"']{6,}["'"'"']' \
        "${SCAN_PATH}" 2>/dev/null || true)
}

scan_for_slack_webhooks() {
    log_info "Scanning for Slack webhooks..."
    
    while IFS= read -r line; do
        if [[ -n "${line}" ]]; then
            local file
            local linenum
            local match
            file=$(echo "${line}" | cut -d: -f1)
            linenum=$(echo "${line}" | cut -d: -f2)
            match=$(echo "${line}" | cut -d: -f3-)
            add_finding "high" "${file}" "${linenum}" "slack_webhook" "${match}" "Slack webhook URL detected"
        fi
    done < <(rg -n --no-heading --hidden \
        'https://hooks\.slack\.com/services/T[a-zA-Z0-9]+/B[a-zA-Z0-9]+/[a-zA-Z0-9]+' \
        "${SCAN_PATH}" 2>/dev/null || true)
}

scan_for_oauth_secrets() {
    log_info "Scanning for OAuth secrets..."
    
    while IFS= read -r line; do
        if [[ -n "${line}" ]]; then
            local file
            local linenum
            local match
            file=$(echo "${line}" | cut -d: -f1)
            linenum=$(echo "${line}" | cut -d: -f2)
            match=$(echo "${line}" | cut -d: -f3-)
            
            # Skip .env files
            if [[ "${file}" =~ \.env$ ]] || [[ "${file}" =~ \.env\. ]]; then
                continue
            fi
            
            add_finding "high" "${file}" "${linenum}" "oauth_secret" "${match}" "OAuth client secret detected"
        fi
    done < <(rg -n --no-heading --hidden \
        '(?i)(client_secret|oauth_secret|oauth_token)[[:space:]]*[:=][[:space:]]*["'"'"']?[a-zA-Z0-9_\-]{20,}["'"'"']?' \
        "${SCAN_PATH}" 2>/dev/null || true)
}

scan_for_encryption_keys() {
    log_info "Scanning for encryption keys..."
    
    while IFS= read -r line; do
        if [[ -n "${line}" ]]; then
            local file
            local linenum
            local match
            file=$(echo "${line}" | cut -d: -f1)
            linenum=$(echo "${line}" | cut -d: -f2)
            match=$(echo "${line}" | cut -d: -f3-)
            add_finding "critical" "${file}" "${linenum}" "encryption_key" "${match}" "Encryption key detected"
        fi
    done < <(rg -n --no-heading --hidden \
        '(?i)(encryption[_\-]?key|cipher[_\-]?key|aes[_\-]?key)[[:space:]]*[:=][[:space:]]*["'"'"']?[a-fA-F0-9]{32,}["'"'"']?' \
        "${SCAN_PATH}" 2>/dev/null || true)
}

#------------------------------------------------------------------------------
# Gitignore Validation
#------------------------------------------------------------------------------

check_gitignore_coverage() {
    log_info "Checking .gitignore coverage..."
    
    local gitignore_file="${SCAN_PATH}/.gitignore"
    
    if [[ ! -f "${gitignore_file}" ]]; then
        GITIGNORE_ISSUES+=("{\"issue\":\"missing\",\"message\":\".gitignore file not found\"}")
        return
    fi
    
    # Required patterns for security
    local required_patterns=(
        ".env"
        ".env.*"
        "*.key"
        "*.pem"
        "*.p12"
        "*.pfx"
        "credentials"
        "secrets"
        ".htpasswd"
        "bun-debug.log"
        ".DS_Store"
    )
    
    for pattern in "${required_patterns[@]}"; do
        if ! grep -qE "^[^#]*${pattern}" "${gitignore_file}" 2>/dev/null; then
            GITIGNORE_ISSUES+=("{\"issue\":\"missing_pattern\",\"pattern\":\"${pattern}\",\"message\":\"Pattern '${pattern}' not found in .gitignore\"}")
        fi
    done
    
    # Check for sensitive files that shouldn't be tracked
    local sensitive_files
    sensitive_files=$(git -C "${SCAN_PATH}" ls-files 2>/dev/null | grep -E '\.(env|key|pem|p12|pfx)$' || true)
    
    if [[ -n "${sensitive_files}" ]]; then
        while IFS= read -r file; do
            if [[ -n "${file}" ]]; then
                GITIGNORE_ISSUES+=("{\"issue\":\"tracked_file\",\"file\":\"${file}\",\"message\":\"Sensitive file '${file}' is tracked in git\"}")
            fi
        done <<< "${sensitive_files}"
    fi
}

#------------------------------------------------------------------------------
# JSON Report Generation
#------------------------------------------------------------------------------

generate_json_report() {
    local timestamp
    timestamp=$(date -u +"%Y-%m-%dT%H:%M:%SZ")
    
    local findings_count=${#FINDINGS[@]}
    local gitignore_count=${#GITIGNORE_ISSUES[@]}
    
    # Determine exit code
    local exit_code=0
    if [[ ${findings_count} -gt 0 ]]; then
        exit_code=1
    fi
    
    # In max severity mode, adjust exit code
    if [[ "${MAX_SEVERITY_MODE}" == "true" ]] && [[ ${findings_count} -gt 0 ]]; then
        if [[ ${CRITICAL_COUNT} -gt 0 ]]; then
            exit_code=1
        elif [[ ${HIGH_COUNT} -gt 0 ]]; then
            exit_code=1
        elif [[ ${MEDIUM_COUNT} -gt 0 ]]; then
            exit_code=2
        else
            exit_code=2
        fi
    fi
    
    # Build JSON arrays
    local findings_json="[]"
    local gitignore_json="[]"
    
    if [[ ${findings_count} -gt 0 ]]; then
        findings_json=$(printf '%s\n' "${FINDINGS[@]}" | jq -s '.')
    fi
    
    if [[ ${gitignore_count} -gt 0 ]]; then
        gitignore_json=$(printf '%s\n' "${GITIGNORE_ISSUES[@]}" | jq -s '.')
    fi
    
    # Generate final report
    local report
    report=$(jq -n \
        --arg timestamp "${timestamp}" \
        --arg scan_path "${SCAN_PATH}" \
        --argjson findings "${findings_json}" \
        --argjson gitignore_issues "${gitignore_json}" \
        --argjson critical_count "${CRITICAL_COUNT}" \
        --argjson high_count "${HIGH_COUNT}" \
        --argjson medium_count "${MEDIUM_COUNT}" \
        --argjson low_count "${LOW_COUNT}" \
        --argjson exit_code "${exit_code}" \
        '{
            timestamp: $timestamp,
            tool: "secrets-scanner",
            version: "1.0.0",
            config: {
                scan_path: $scan_path,
                min_severity: "low"
            },
            summary: {
                total_findings: ($critical_count + $high_count + $medium_count + $low_count),
                by_severity: {
                    critical: $critical_count,
                    high: $high_count,
                    medium: $medium_count,
                    low: $low_count
                },
                gitignore_issues: ($gitignore_issues | length),
                exit_code: $exit_code
            },
            findings: $findings,
            gitignore_issues: $gitignore_issues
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
            -p|--path)
                SCAN_PATH="$2"
                shift 2
                ;;
            -e|--exclude)
                EXTRA_EXCLUDES+=("$2")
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
            -s|--severity)
                MIN_SEVERITY="$2"
                shift 2
                ;;
            --max-severity)
                MAX_SEVERITY_MODE=true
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
    if ! command -v rg &>/dev/null; then
        echo "Error: ripgrep (rg) is required but not installed" >&2
        exit 2
    fi
    
    if ! command -v jq &>/dev/null; then
        echo "Error: jq is required but not installed" >&2
        exit 2
    fi
    
    # Validate scan path
    if [[ ! -d "${SCAN_PATH}" ]]; then
        echo "Error: Scan path does not exist: ${SCAN_PATH}" >&2
        exit 2
    fi
    
    # Run all scans
    scan_for_aws_keys
    scan_for_github_tokens
    scan_for_stripe_keys
    scan_for_jwt_secrets
    scan_for_database_passwords
    scan_for_api_keys
    scan_for_passwords
    scan_for_slack_webhooks
    scan_for_oauth_secrets
    scan_for_encryption_keys
    
    # Check gitignore
    check_gitignore_coverage
    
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
