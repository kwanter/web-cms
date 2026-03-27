#!/usr/bin/env bash
#
# run-full-scan.sh - Full Infrastructure Security Scan Orchestrator
#
# Runs all scanning scripts and aggregates results into a single report.
# Generates timestamped output files for audit and compliance purposes.
#
# Exit codes:
#   0 - All checks passed (no errors or warnings)
#   1 - Critical issues found
#   2 - Warnings found (no critical issues)
#
# Usage:
#   ./run-full-scan.sh [OPTIONS]
#
# Options:
#   -h, --help              Show this help message
#   -o, --output-dir DIR    Directory for output files (default: ./reports)
#   -q, --quiet             Suppress stdout output
#   --skip SCRIPT           Skip specific scan script (can be used multiple times)
#   --env-file FILE         Path to .env file for env-validator
#   --db-host HOST          Database host for mysql-health-check
#   --db-user USER          Database user for mysql-health-check
#   --no-timestamp          Don't include timestamp in output filename
#
# Examples:
#   ./run-full-scan.sh
#   ./run-full-scan.sh -o /var/log/security-scans
#   ./run-full-scan.sh --skip secrets-scanner --quiet
#

set -euo pipefail

readonly SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
readonly PROJECT_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"
readonly SCRIPT_NAME="$(basename "${BASH_SOURCE[0]}")"
readonly VERSION="1.0.0"

# Default options
OUTPUT_DIR="${PROJECT_ROOT}/reports"
QUIET=false
NO_TIMESTAMP=false
declare -a SKIP_SCRIPTS=()
declare -A SCRIPT_OPTIONS=()

# Colors for terminal output
readonly RED='\033[0;31m'
readonly GREEN='\033[0;32m'
readonly YELLOW='\033[0;33m'
readonly BLUE='\033[0;34m'
readonly BOLD='\033[1m'
readonly NC='\033[0m'

# Scan scripts to run (in order)
declare -a SCAN_SCRIPTS=(
    "env-validator.sh"
    "mysql-health-check.sh"
    "secrets-scanner.sh"
    "config-audit.sh"
)

# Result tracking
declare -A SCAN_RESULTS=()
declare -A SCAN_EXIT_CODES=()
declare -a SCAN_ERRORS=()

#------------------------------------------------------------------------------
# Utility Functions
#------------------------------------------------------------------------------

print_usage() {
    cat << EOF
${SCRIPT_NAME} v${VERSION} - Full Infrastructure Security Scan

USAGE:
    ${SCRIPT_NAME} [OPTIONS]

OPTIONS:
    -h, --help              Show this help message
    -o, --output-dir DIR    Directory for output files (default: ${OUTPUT_DIR})
    -q, --quiet             Suppress stdout output
    --skip SCRIPT           Skip specific scan script (can be used multiple times)
    --env-file FILE         Path to .env file for env-validator
    --db-host HOST          Database host for mysql-health-check
    --db-user USER          Database user for mysql-health-check
    --no-timestamp          Don't include timestamp in output filename

EXIT CODES:
    0 - All checks passed
    1 - Critical issues found
    2 - Warnings found (no critical issues)

EXAMPLES:
    ${SCRIPT_NAME}
    ${SCRIPT_NAME} -o /var/log/security-scans
    ${SCRIPT_NAME} --skip secrets-scanner --quiet

OUTPUT FILES:
    - Full report: infrastructure-scan-YYYYMMDD-HHMMSS.json
    - Individual scan reports in output directory
EOF
}

log_info() {
    [[ "${QUIET}" == "true" ]] && return
    echo -e "${BLUE}[INFO]${NC} $1"
}

log_success() {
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

log_section() {
    [[ "${QUIET}" == "true" ]] && return
    echo ""
    echo -e "${BOLD}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
    echo -e "${BOLD}  $1${NC}"
    echo -e "${BOLD}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
}

should_skip() {
    local script="$1"
    for skip in "${SKIP_SCRIPTS[@]}"; do
        if [[ "${script}" == "${skip}" ]] || [[ "${script}" == "${skip}.sh" ]]; then
            return 0
        fi
    done
    return 1
}

#------------------------------------------------------------------------------
# Script Execution Functions
#------------------------------------------------------------------------------

run_env_validator() {
    local script="${SCRIPT_DIR}/env-validator.sh"
    local output_file="${OUTPUT_DIR}/env-validator.json"
    
    if [[ ! -x "${script}" ]]; then
        SCAN_ERRORS+=("env-validator.sh not found or not executable")
        return 2
    fi
    
    local opts=()
    opts+=("-o" "${output_file}")
    opts+=("-q")
    
    if [[ -n "${SCRIPT_OPTIONS[env_file]:-}" ]]; then
        opts+=("-e" "${SCRIPT_OPTIONS[env_file]}")
    fi
    
    log_info "Running environment variable validation..."
    
    local exit_code=0
    if "${script}" "${opts[@]}" 2>/dev/null; then
        log_success "Environment validation passed"
        exit_code=0
    else
        exit_code=$?
        if [[ ${exit_code} -eq 1 ]]; then
            log_error "Environment validation failed with errors"
        elif [[ ${exit_code} -eq 2 ]]; then
            log_warning "Environment validation completed with warnings"
        fi
    fi
    
    SCAN_EXIT_CODES[env-validator]=${exit_code}
    
    if [[ -f "${output_file}" ]]; then
        SCAN_RESULTS[env-validator]=$(cat "${output_file}")
    fi
    
    return ${exit_code}
}

run_mysql_health_check() {
    local script="${SCRIPT_DIR}/mysql-health-check.sh"
    local output_file="${OUTPUT_DIR}/mysql-health-check.json"
    
    if [[ ! -x "${script}" ]]; then
        SCAN_ERRORS+=("mysql-health-check.sh not found or not executable")
        return 2
    fi
    
    local opts=()
    opts+=("-o" "${output_file}")
    opts+=("-q")
    
    if [[ -n "${SCRIPT_OPTIONS[db_host]:-}" ]]; then
        opts+=("-H" "${SCRIPT_OPTIONS[db_host]}")
    fi
    
    if [[ -n "${SCRIPT_OPTIONS[db_user]:-}" ]]; then
        opts+=("-u" "${SCRIPT_OPTIONS[db_user]}")
    fi
    
    log_info "Running MySQL health check..."
    
    local exit_code=0
    if "${script}" "${opts[@]}" 2>/dev/null; then
        log_success "MySQL health check passed"
        exit_code=0
    else
        exit_code=$?
        if [[ ${exit_code} -eq 1 ]]; then
            log_error "MySQL health check failed with errors"
        elif [[ ${exit_code} -eq 2 ]]; then
            log_warning "MySQL health check completed with warnings"
        fi
    fi
    
    SCAN_EXIT_CODES[mysql-health-check]=${exit_code}
    
    if [[ -f "${output_file}" ]]; then
        SCAN_RESULTS[mysql-health-check]=$(cat "${output_file}")
    fi
    
    return ${exit_code}
}

run_secrets_scanner() {
    local script="${SCRIPT_DIR}/secrets-scanner.sh"
    local output_file="${OUTPUT_DIR}/secrets-scanner.json"
    
    if [[ ! -x "${script}" ]]; then
        SCAN_ERRORS+=("secrets-scanner.sh not found or not executable")
        return 2
    fi
    
    log_info "Running secrets scanner..."
    
    local exit_code=0
    if "${script}" -o "${output_file}" -q 2>/dev/null; then
        log_success "No secrets detected"
        exit_code=0
    else
        exit_code=$?
        if [[ ${exit_code} -eq 1 ]]; then
            log_error "Potential secrets detected!"
        elif [[ ${exit_code} -eq 2 ]]; then
            log_warning "Secrets scan completed with warnings"
        fi
    fi
    
    SCAN_EXIT_CODES[secrets-scanner]=${exit_code}
    
    if [[ -f "${output_file}" ]]; then
        SCAN_RESULTS[secrets-scanner]=$(cat "${output_file}")
    fi
    
    return ${exit_code}
}

run_config_audit() {
    local script="${SCRIPT_DIR}/config-audit.sh"
    local output_file="${OUTPUT_DIR}/config-audit.json"
    
    if [[ ! -x "${script}" ]]; then
        SCAN_ERRORS+=("config-audit.sh not found or not executable")
        return 2
    fi
    
    log_info "Running configuration audit..."
    
    local exit_code=0
    if "${script}" -o "${output_file}" -q 2>/dev/null; then
        log_success "Configuration audit passed"
        exit_code=0
    else
        exit_code=$?
        if [[ ${exit_code} -eq 1 ]]; then
            log_error "Configuration audit failed with errors"
        elif [[ ${exit_code} -eq 2 ]]; then
            log_warning "Configuration audit completed with warnings"
        fi
    fi
    
    SCAN_EXIT_CODES[config-audit]=${exit_code}
    
    if [[ -f "${output_file}" ]]; then
        SCAN_RESULTS[config-audit]=$(cat "${output_file}")
    fi
    
    return ${exit_code}
}

#------------------------------------------------------------------------------
# Report Generation
#------------------------------------------------------------------------------

generate_aggregated_report() {
    local timestamp
    timestamp=$(date -u +"%Y-%m-%dT%H:%M:%SZ")
    
    local timestamp_file
    if [[ "${NO_TIMESTAMP}" == "true" ]]; then
        timestamp_file=""
    else
        timestamp_file=$(date +"%Y%m%d-%H%M%S")
    fi
    
    # Calculate overall summary
    local total_errors=0
    local total_warnings=0
    local total_passed=0
    local overall_exit_code=0
    
    # Aggregate results from each scan
    declare -A scan_summaries=()
    
    for scan_name in "${!SCAN_RESULTS[@]}"; do
        local result="${SCAN_RESULTS[${scan_name}]}"
        
        if [[ -n "${result}" ]]; then
            local errors warnings passed
            errors=$(echo "${result}" | jq -r '.summary.errors // .summary.total_findings // 0' 2>/dev/null || echo "0")
            warnings=$(echo "${result}" | jq -r '.summary.warnings // 0' 2>/dev/null || echo "0")
            passed=$(echo "${result}" | jq -r '.summary.passed // .summary.total_checks // 0' 2>/dev/null || echo "0")
            
            total_errors=$((total_errors + errors))
            total_warnings=$((total_warnings + warnings))
            total_passed=$((total_passed + passed))
            
            scan_summaries[${scan_name}]=$(jq -n \
                --arg name "${scan_name}" \
                --argjson errors "${errors}" \
                --argjson warnings "${warnings}" \
                --argjson passed "${passed}" \
                --argjson exit_code "${SCAN_EXIT_CODES[${scan_name}]:-0}" \
                '{
                    name: $name,
                    errors: $errors,
                    warnings: $warnings,
                    passed: $passed,
                    exit_code: $exit_code
                }')
        fi
    done
    
    # Add scan errors
    for error in "${SCAN_ERRORS[@]}"; do
        total_errors=$((total_errors + 1))
    done
    
    # Determine overall exit code
    if [[ ${total_errors} -gt 0 ]]; then
        overall_exit_code=1
    elif [[ ${total_warnings} -gt 0 ]]; then
        overall_exit_code=2
    fi
    
    # Build scan summaries array
    local summaries_json="[]"
    if [[ ${#scan_summaries[@]} -gt 0 ]]; then
        summaries_json=$(printf '%s\n' "${scan_summaries[@]}" | jq -s '.')
    fi
    
    # Build individual results object
    local results_json="{}"
    for scan_name in "${!SCAN_RESULTS[@]}"; do
        results_json=$(echo "${results_json}" | jq --arg name "${scan_name}" --argjson result "${SCAN_RESULTS[${scan_name}]}" '. + {($name): $result}')
    done
    
    # Build scan errors array
    local errors_json="[]"
    if [[ ${#SCAN_ERRORS[@]} -gt 0 ]]; then
        errors_json=$(printf '"%s"\n' "${SCAN_ERRORS[@]}" | jq -s '.')
    fi
    
    # Generate final report
    local report
    report=$(jq -n \
        --arg timestamp "${timestamp}" \
        --arg project_root "${PROJECT_ROOT}" \
        --argjson total_errors "${total_errors}" \
        --argjson total_warnings "${total_warnings}" \
        --argjson total_passed "${total_passed}" \
        --argjson overall_exit_code "${overall_exit_code}" \
        --argjson scan_summaries "${summaries_json}" \
        --argjson results "${results_json}" \
        --argjson scan_errors "${errors_json}" \
        '{
            timestamp: $timestamp,
            tool: "run-full-scan",
            version: "1.0.0",
            config: {
                project_root: $project_root
            },
            summary: {
                total_scans: ($scan_summaries | length),
                total_checks: ($total_errors + $total_warnings + $total_passed),
                passed: $total_passed,
                warnings: $total_warnings,
                errors: $total_errors,
                exit_code: $overall_exit_code
            },
            scan_summaries: $scan_summaries,
            scan_errors: $scan_errors,
            results: $results
        }')
    
    echo "${report}"
}

print_summary() {
    local report="$1"
    
    log_section "SCAN SUMMARY"
    
    local total_scans total_passed total_warnings total_errors exit_code
    total_scans=$(echo "${report}" | jq -r '.summary.total_scans')
    total_passed=$(echo "${report}" | jq -r '.summary.passed')
    total_warnings=$(echo "${report}" | jq -r '.summary.warnings')
    total_errors=$(echo "${report}" | jq -r '.summary.errors')
    exit_code=$(echo "${report}" | jq -r '.summary.exit_code')
    
    echo ""
    echo "  Scans Completed:  ${total_scans}"
    echo "  Checks Passed:    ${GREEN}${total_passed}${NC}"
    echo "  Warnings:         ${YELLOW}${total_warnings}${NC}"
    echo "  Errors:           ${RED}${total_errors}${NC}"
    echo ""
    
    # Print per-scan summary
    echo "  Individual Scan Results:"
    echo "${report}" | jq -r '.scan_summaries[] | "    - \(.name): \(.exit_code | if . == 0 then "PASS" elif . == 1 then "FAIL" else "WARN" end) (\(.errors) errors, \(.warnings) warnings)"' 2>/dev/null || true
    echo ""
    
    # Print scan errors if any
    if [[ ${#SCAN_ERRORS[@]} -gt 0 ]]; then
        echo "  Scan Execution Errors:"
        for error in "${SCAN_ERRORS[@]}"; do
            echo "    - ${RED}${error}${NC}"
        done
        echo ""
    fi
    
    # Print final status
    case ${exit_code} in
        0)
            echo -e "  ${GREEN}${BOLD}✓ All security checks passed${NC}"
            ;;
        1)
            echo -e "  ${RED}${BOLD}✗ Critical security issues found${NC}"
            ;;
        2)
            echo -e "  ${YELLOW}${BOLD}⚠ Security scan completed with warnings${NC}"
            ;;
    esac
    
    log_section "END OF REPORT"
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
            -o|--output-dir)
                OUTPUT_DIR="$2"
                shift 2
                ;;
            -q|--quiet)
                QUIET=true
                shift
                ;;
            --skip)
                SKIP_SCRIPTS+=("$2")
                shift 2
                ;;
            --env-file)
                SCRIPT_OPTIONS[env_file]="$2"
                shift 2
                ;;
            --db-host)
                SCRIPT_OPTIONS[db_host]="$2"
                shift 2
                ;;
            --db-user)
                SCRIPT_OPTIONS[db_user]="$2"
                shift 2
                ;;
            --no-timestamp)
                NO_TIMESTAMP=true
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

make_scripts_executable() {
    for script in "${SCAN_SCRIPTS[@]}"; do
        local script_path="${SCRIPT_DIR}/${script}"
        if [[ -f "${script_path}" ]] && [[ ! -x "${script_path}" ]]; then
            chmod +x "${script_path}" 2>/dev/null || true
        fi
    done
}

main() {
    parse_args "$@"
    
    # Check for required tools
    if ! command -v jq &>/dev/null; then
        echo "Error: jq is required but not installed" >&2
        exit 2
    fi
    
    # Ensure scripts are executable
    make_scripts_executable
    
    # Create output directory
    mkdir -p "${OUTPUT_DIR}"
    
    # Generate timestamp for output file
    local timestamp_file
    if [[ "${NO_TIMESTAMP}" == "true" ]]; then
        timestamp_file=""
        OUTPUT_FILE="${OUTPUT_DIR}/infrastructure-scan.json"
    else
        timestamp_file=$(date +"%Y%m%d-%H%M%S")
        OUTPUT_FILE="${OUTPUT_DIR}/infrastructure-scan-${timestamp_file}.json"
    fi
    
    log_section "INFRASTRUCTURE SECURITY SCAN"
    log_info "Starting full security scan at $(date)"
    log_info "Output directory: ${OUTPUT_DIR}"
    log_info "Project root: ${PROJECT_ROOT}"
    
    # Track overall exit code
    local overall_exit_code=0
    
    # Run env-validator
    if ! should_skip "env-validator.sh"; then
        run_env_validator || overall_exit_code=1
    else
        log_info "Skipping env-validator (user requested)"
    fi
    
    # Run mysql-health-check
    if ! should_skip "mysql-health-check.sh"; then
        run_mysql_health_check || overall_exit_code=1
    else
        log_info "Skipping mysql-health-check (user requested)"
    fi
    
    # Run secrets-scanner
    if ! should_skip "secrets-scanner.sh"; then
        run_secrets_scanner || overall_exit_code=1
    else
        log_info "Skipping secrets-scanner (user requested)"
    fi
    
    # Run config-audit
    if ! should_skip "config-audit.sh"; then
        run_config_audit || overall_exit_code=1
    else
        log_info "Skipping config-audit (user requested)"
    fi
    
    # Generate aggregated report
    log_info "Generating aggregated report..."
    local report
    report=$(generate_aggregated_report)
    
    # Write report to file
    echo "${report}" > "${OUTPUT_FILE}"
    log_info "Full report written to: ${OUTPUT_FILE}"
    
    # Print summary
    print_summary "${report}"
    
    # Return appropriate exit code
    local exit_code
    exit_code=$(echo "${report}" | jq -r '.summary.exit_code')
    exit "${exit_code}"
}

main "$@"
