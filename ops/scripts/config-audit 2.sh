#!/usr/bin/env bash

#
# config-audit.sh - Configuration Security Audit Script
#
# Validates Apache/nginx configuration, SSL/TLS settings, systemd service
# files, and supervisor configurations for security best practices.
#
# Exit codes:
#   0 - All checks passed
#   1 - Critical issues found
#   2 - Warnings found (no critical issues)
#
# Usage:
#   ./config-audit.sh [OPTIONS]
#
# Options:
#   -h, --help              Show this help message
#   -p, --path PATH         Path to project root (default: auto-detect)
#   -o, --output FILE       Write JSON report to file
#   -q, --quiet             Suppress stdout output
#   --apache-config FILE    Path to Apache config file or directory
#   --nginx-config FILE     Path to nginx config file or directory
#   --systemd-dir DIR       Path to systemd service files directory
#   --supervisor-config FILE Path to supervisor config file
#
# Examples:
#   ./config-audit.sh
#   ./config-audit.sh --apache-config /etc/apache2/sites-available/
#   ./config-audit.sh -o report.json --quiet
#

set -euo pipefail

readonly SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"
readonly SCRIPT_NAME="$(basename "${BASH_SOURCE[0]}")"
readonly VERSION="1.0.0"

# Default options
OUTPUT_FILE=""
QUIET=false
APACHE_CONFIG=""
NGINX_CONFIG=""
SYSTEMD_DIR=""
SUPERVISOR_CONFIG=""
PROJECT_ROOT_OVERRIDE=""

# Colors for terminal output
readonly RED='\033[0;31m'
readonly GREEN='\033[0;32m'
readonly YELLOW='\033[0;33m'
readonly BLUE='\033[0;34m'
readonly NC='\033[0m'

# Result tracking
declare -a ERRORS=()
declare -a WARNINGS=()
declare -a PASSED=()
CONFIG_SUMMARY_COUNT=0
APACHE_CONFIG_PATHS=""
NGINX_CONFIG_PATHS=""

#------------------------------------------------------------------------------
# Utility Functions
#------------------------------------------------------------------------------

print_usage() {
    cat << EOF
${SCRIPT_NAME} v${VERSION} - Configuration Security Audit

USAGE:
    ${SCRIPT_NAME} [OPTIONS]

OPTIONS:
    -h, --help              Show this help message
    -p, --path PATH         Path to project root (default: ${PROJECT_ROOT})
    -o, --output FILE       Write JSON report to file
    -q, --quiet             Suppress stdout output
    --apache-config FILE    Path to Apache config file or directory
    --nginx-config FILE     Path to nginx config file or directory
    --systemd-dir DIR       Path to systemd service files directory
    --supervisor-config FILE Path to supervisor config file

EXIT CODES:
    0 - All checks passed
    1 - Critical issues found
    2 - Warnings found (no critical issues)

EXAMPLES:
    ${SCRIPT_NAME}
    ${SCRIPT_NAME} --apache-config /etc/apache2/sites-available/
    ${SCRIPT_NAME} -o report.json --quiet

REQUIREMENTS:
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

log_debug() {
    [[ "${QUIET}" == "true" ]] && return
    echo -e "${BLUE}[INFO]${NC} $1"
}

add_result() {
    local status="$1"
    local category="$2"
    local check="$3"
    local message="$4"
    local details="${5:-}"
    
    local result
    result=$(jq -n \
        --arg category "${category}" \
        --arg check "${check}" \
        --arg message "${message}" \
        --arg details "${details}" \
        '{
            category: $category,
            check: $check,
            message: $message,
            details: $details
        }')
    
    case "${status}" in
        error)
            ERRORS+=("${result}")
            log_error "[${category}] ${check}: ${message}"
            ;;
        warning)
            WARNINGS+=("${result}")
            log_warning "[${category}] ${check}: ${message}"
            ;;
        pass)
            PASSED+=("${result}")
            log_info "[${category}] ${check}: ${message}"
            ;;
    esac
}

#------------------------------------------------------------------------------
# Apache Configuration Checks
#------------------------------------------------------------------------------

check_apache_config() {
    log_debug "Checking Apache configuration..."
    
    local config_paths=()
    
    # Determine config paths
    if [[ -n "${APACHE_CONFIG}" ]]; then
        config_paths+=("${APACHE_CONFIG}")
    else
        # Common Apache config locations
        local common_paths=(
            "/etc/apache2/sites-available"
            "/etc/apache2/conf.d"
            "/etc/httpd/conf.d"
            "/etc/httpd/sites-available"
            "${PROJECT_ROOT}/ops/apache"
        )
        
        for path in "${common_paths[@]}"; do
            if [[ -d "${path}" ]] || [[ -f "${path}" ]]; then
                config_paths+=("${path}")
            fi
        done
    fi
    
    if [[ ${#config_paths[@]} -eq 0 ]]; then
        add_result "warning" "apache" "config_not_found" "No Apache configuration files found"
        return
    fi
    
    APACHE_CONFIG_PATHS=$(IFS=,; echo "${config_paths[*]}")
    CONFIG_SUMMARY_COUNT=$((CONFIG_SUMMARY_COUNT + 1))
    
    # Check each config path
    for config_path in "${config_paths[@]}"; do
        if [[ -d "${config_path}" ]]; then
            while IFS= read -r file; do
                [[ -n "${file}" ]] && audit_apache_file "${file}"
            done < <(find "${config_path}" -name "*.conf" -type f 2>/dev/null)
        elif [[ -f "${config_path}" ]]; then
            audit_apache_file "${config_path}"
        fi
    done
}

audit_apache_file() {
    local file="$1"
    local content
    content=$(cat "${file}" 2>/dev/null) || return
    
    # Check for ServerTokens
    if echo "${content}" | grep -qiE "ServerTokens\s+Full"; then
        add_result "warning" "apache" "server_tokens" "ServerTokens is set to Full (exposes version)" "${file}"
    elif echo "${content}" | grep -qiE "ServerTokens\s+(Prod|ProductOnly)"; then
        add_result "pass" "apache" "server_tokens" "ServerTokens is properly restricted" "${file}"
    fi
    
    # Check for ServerSignature
    if echo "${content}" | grep -qiE "ServerSignature\s+On"; then
        add_result "warning" "apache" "server_signature" "ServerSignature is enabled" "${file}"
    elif echo "${content}" | grep -qiE "ServerSignature\s+Off"; then
        add_result "pass" "apache" "server_signature" "ServerSignature is disabled" "${file}"
    fi
    
    # Check for directory listing
    if echo "${content}" | grep -qiE "Options\s+.*Indexes" && ! echo "${content}" | grep -qiE "Options\s+.*-Indexes"; then
        add_result "warning" "apache" "directory_listing" "Directory listing may be enabled" "${file}"
    fi
    
    # Check for .htaccess override
    if echo "${content}" | grep -qiE "AllowOverride\s+None"; then
        add_result "pass" "apache" "htaccess_override" "AllowOverride is set to None (secure)" "${file}"
    elif echo "${content}" | grep -qiE "AllowOverride\s+All"; then
        add_result "warning" "apache" "htaccess_override" "AllowOverride All may allow unauthorized config changes" "${file}"
    fi
    
    # Check for SSL configuration
    if echo "${content}" | grep -qiE "<VirtualHost.*:443>"; then
        if echo "${content}" | grep -qiE "SSLEngine\s+on"; then
            add_result "pass" "apache" "ssl_enabled" "SSL is enabled" "${file}"
            
            # Check SSL protocol
            if echo "${content}" | grep -qiE "SSLProtocol\s+.*TLSv1(?!\.3)"; then
                add_result "warning" "apache" "ssl_protocol" "Outdated TLS version may be enabled" "${file}"
            fi
            
            # Check for strong ciphers
            if echo "${content}" | grep -qiE "SSLCipherSuite"; then
                add_result "pass" "apache" "ssl_ciphers" "Custom cipher suite is configured" "${file}"
            fi
        fi
    fi
    
    # Check for trace method
    if echo "${content}" | grep -qiE "TraceEnable\s+On"; then
        add_result "warning" "apache" "trace_method" "TRACE method is enabled" "${file}"
    elif echo "${content}" | grep -qiE "TraceEnable\s+Off"; then
        add_result "pass" "apache" "trace_method" "TRACE method is disabled" "${file}"
    fi
    
    # Check for security headers
    local has_headers=false
    if echo "${content}" | grep -qiE "Header\s+(set|always)\s+X-Frame-Options"; then
        has_headers=true
        add_result "pass" "apache" "security_headers" "X-Frame-Options header is set" "${file}"
    else
        add_result "warning" "apache" "security_headers" "X-Frame-Options header not found" "${file}"
    fi
    
    # Check for DocumentRoot exposure
    if echo "${content}" | grep -qiE "DocumentRoot\s+/var/www"; then
        add_result "pass" "apache" "document_root" "DocumentRoot is in standard location" "${file}"
    fi
}

#------------------------------------------------------------------------------
# Nginx Configuration Checks
#------------------------------------------------------------------------------

check_nginx_config() {
    log_debug "Checking Nginx configuration..."
    
    local config_paths=()
    
    if [[ -n "${NGINX_CONFIG}" ]]; then
        config_paths+=("${NGINX_CONFIG}")
    else
        local common_paths=(
            "/etc/nginx/sites-available"
            "/etc/nginx/conf.d"
            "/usr/local/nginx/conf"
            "${PROJECT_ROOT}/ops/nginx"
        )
        
        for path in "${common_paths[@]}"; do
            if [[ -d "${path}" ]] || [[ -f "${path}" ]]; then
                config_paths+=("${path}")
            fi
        done
    fi
    
    if [[ ${#config_paths[@]} -eq 0 ]]; then
        add_result "warning" "nginx" "config_not_found" "No Nginx configuration files found"
        return
    fi
    
    NGINX_CONFIG_PATHS=$(IFS=,; echo "${config_paths[*]}")
    CONFIG_SUMMARY_COUNT=$((CONFIG_SUMMARY_COUNT + 1))
    
    for config_path in "${config_paths[@]}"; do
        if [[ -d "${config_path}" ]]; then
            while IFS= read -r file; do
                [[ -n "${file}" ]] && audit_nginx_file "${file}"
            done < <(find "${config_path}" -name "*.conf" -type f 2>/dev/null)
        elif [[ -f "${config_path}" ]]; then
            audit_nginx_file "${config_path}"
        fi
    done
}

audit_nginx_file() {
    local file="$1"
    local content
    content=$(cat "${file}" 2>/dev/null) || return
    
    # Check for server tokens
    if echo "${content}" | grep -qiE "server_tokens\s+on"; then
        add_result "warning" "nginx" "server_tokens" "server_tokens is enabled (exposes version)" "${file}"
    elif echo "${content}" | grep -qiE "server_tokens\s+off"; then
        add_result "pass" "nginx" "server_tokens" "server_tokens is disabled" "${file}"
    fi
    
    # Check for SSL configuration
    if echo "${content}" | grep -qiE "listen\s+.*443.*ssl"; then
        add_result "pass" "nginx" "ssl_enabled" "SSL is configured" "${file}"
        
        # Check SSL protocols
        if echo "${content}" | grep -qiE "ssl_protocols"; then
            if echo "${content}" | grep -qiE "ssl_protocols.*TLSv1[^\.3]"; then
                add_result "warning" "nginx" "ssl_protocol" "Outdated TLS version may be enabled" "${file}"
            elif echo "${content}" | grep -qiE "ssl_protocols.*TLSv1\.3"; then
                add_result "pass" "nginx" "ssl_protocol" "TLS 1.3 is enabled" "${file}"
            fi
        fi
        
        # Check for SSL ciphers
        if echo "${content}" | grep -qiE "ssl_ciphers"; then
            add_result "pass" "nginx" "ssl_ciphers" "Custom cipher suite is configured" "${file}"
        fi
        
        # Check for HSTS
        if echo "${content}" | grep -qiE "add_header\s+Strict-Transport-Security"; then
            add_result "pass" "nginx" "hsts" "HSTS header is configured" "${file}"
        else
            add_result "warning" "nginx" "hsts" "HSTS header not found" "${file}"
        fi
    fi
    
    # Check for security headers
    if echo "${content}" | grep -qiE "add_header\s+X-Frame-Options"; then
        add_result "pass" "nginx" "x_frame_options" "X-Frame-Options header is set" "${file}"
    else
        add_result "warning" "nginx" "x_frame_options" "X-Frame-Options header not found" "${file}"
    fi
    
    if echo "${content}" | grep -qiE "add_header\s+X-Content-Type-Options"; then
        add_result "pass" "nginx" "x_content_type" "X-Content-Type-Options header is set" "${file}"
    fi
    
    if echo "${content}" | grep -qiE "add_header\s+X-XSS-Protection"; then
        add_result "pass" "nginx" "xss_protection" "X-XSS-Protection header is set" "${file}"
    fi
    
    # Check for client body size
    if echo "${content}" | grep -qiE "client_max_body_size"; then
        add_result "pass" "nginx" "client_body_size" "Client body size is limited" "${file}"
    fi
    
    # Check for autoindex
    if echo "${content}" | grep -qiE "autoindex\s+on"; then
        add_result "warning" "nginx" "autoindex" "Directory listing (autoindex) is enabled" "${file}"
    fi
    
    # Check for hidden file access
    if echo "${content}" | grep -qiE "location\s+.*\.\w"; then
        if echo "${content}" | grep -qiE "deny\s+all"; then
            add_result "pass" "nginx" "hidden_files" "Hidden files are protected" "${file}"
        fi
    fi
}

#------------------------------------------------------------------------------
# SSL/TLS Configuration Checks
#------------------------------------------------------------------------------

check_ssl_config() {
    log_debug "Checking SSL/TLS configuration..."
    
    # Check for SSL certificate files
    local cert_paths=(
        "/etc/ssl/certs"
        "/etc/letsencrypt/live"
        "/etc/pki/tls/certs"
    )
    
    local found_certs=false
    for path in "${cert_paths[@]}"; do
        if [[ -d "${path}" ]]; then
            found_certs=true
            # Check for self-signed certificates
            while IFS= read -r cert; do
                if [[ -n "${cert}" ]]; then
                    if openssl x509 -in "${cert}" -noout -issuer 2>/dev/null | grep -qi "self"; then
                        add_result "warning" "ssl" "self_signed_cert" "Self-signed certificate found: ${cert}"
                    fi
                fi
            done < <(find "${path}" -name "*.pem" -o -name "*.crt" 2>/dev/null | head -20)
        fi
    done
    
    if [[ "${found_certs}" == "true" ]]; then
        add_result "pass" "ssl" "certificates" "SSL certificate directory found"
    fi
    
    # Check OpenSSL configuration
    if [[ -f "/etc/ssl/openssl.cnf" ]]; then
        local openssl_config
        openssl_config=$(cat "/etc/ssl/openssl.cnf" 2>/dev/null) || return
        
        if echo "${openssl_config}" | grep -qiE "CipherString\s*="; then
            add_result "pass" "ssl" "openssl_config" "OpenSSL cipher string is configured"
        fi
    fi
    
    # Check for certificate expiration (if openssl available)
    if command -v openssl &>/dev/null; then
        for path in "${cert_paths[@]}"; do
            if [[ -d "${path}" ]]; then
                while IFS= read -r cert; do
                    if [[ -n "${cert}" ]]; then
                        local expiry
                        expiry=$(openssl x509 -in "${cert}" -noout -enddate 2>/dev/null | cut -d= -f2) || continue
                        local expiry_epoch
                        expiry_epoch=$(date -j -f "%b %d %T %Y %Z" "${expiry}" +%s 2>/dev/null) || continue
                        local now_epoch
                        now_epoch=$(date +%s)
                        local days_left=$(( (expiry_epoch - now_epoch) / 86400 ))
                        
                        if [[ ${days_left} -lt 0 ]]; then
                            add_result "error" "ssl" "cert_expired" "Certificate expired: ${cert}"
                        elif [[ ${days_left} -lt 30 ]]; then
                            add_result "warning" "ssl" "cert_expiring" "Certificate expiring soon (${days_left} days): ${cert}"
                        fi
                    fi
                done < <(find "${path}" -name "*.pem" -o -name "*.crt" 2>/dev/null | head -10)
            fi
        done
    fi
}

#------------------------------------------------------------------------------
# Systemd Service Checks
#------------------------------------------------------------------------------

check_systemd_services() {
    log_debug "Checking Systemd service files..."
    
    local service_paths=()
    
    if [[ -n "${SYSTEMD_DIR}" ]]; then
        service_paths+=("${SYSTEMD_DIR}")
    else
        local common_paths=(
            "/etc/systemd/system"
            "/lib/systemd/system"
            "${PROJECT_ROOT}/ops/systemd"
        )
        
        for path in "${common_paths[@]}"; do
            if [[ -d "${path}" ]]; then
                service_paths+=("${path}")
            fi
        done
    fi
    
    if [[ ${#service_paths[@]} -eq 0 ]]; then
        add_result "warning" "systemd" "config_not_found" "No systemd service directories found"
        return
    fi
    
    for service_path in "${service_paths[@]}"; do
        # Look for project-related service files
        while IFS= read -r file; do
            [[ -n "${file}" ]] && audit_systemd_file "${file}"
        done < <(find "${service_path}" -name "*.service" -type f 2>/dev/null | head -50)
    done
}

audit_systemd_file() {
    local file="$1"
    local content
    content=$(cat "${file}" 2>/dev/null) || return
    
    local filename
    filename=$(basename "${file}")
    
    # Check for User directive
    if echo "${content}" | grep -qiE "User=root" && ! echo "${filename}" | grep -qiE "system|dbus"; then
        add_result "warning" "systemd" "user_directive" "Service runs as root: ${filename}" "${file}"
    elif echo "${content}" | grep -qiE "User=\w+"; then
        add_result "pass" "systemd" "user_directive" "Service runs as non-root user: ${filename}" "${file}"
    fi
    
    # Check for working directory
    if echo "${content}" | grep -qiE "WorkingDirectory="; then
        add_result "pass" "systemd" "working_directory" "WorkingDirectory is set: ${filename}" "${file}"
    fi
    
    # Check for restart policy
    if echo "${content}" | grep -qiE "Restart=(always|on-failure)"; then
        add_result "pass" "systemd" "restart_policy" "Restart policy is configured: ${filename}" "${file}"
    fi
    
    # Check for environment file
    if echo "${content}" | grep -qiE "EnvironmentFile="; then
        add_result "pass" "systemd" "environment_file" "EnvironmentFile is configured: ${filename}" "${file}"
    fi
    
    # Check for hardening options
    local hardening_options=(
        "NoNewPrivileges"
        "PrivateTmp"
        "ProtectSystem"
        "ProtectHome"
        "ReadWritePaths"
        "CapabilityBoundingSet"
    )
    
    local hardening_count=0
    for opt in "${hardening_options[@]}"; do
        if echo "${content}" | grep -qiE "${opt}="; then
            ((hardening_count++))
        fi
    done
    
    if [[ ${hardening_count} -ge 3 ]]; then
        add_result "pass" "systemd" "hardening" "Service has good hardening (${hardening_count} options): ${filename}" "${file}"
    elif [[ ${hardening_count} -gt 0 ]]; then
        add_result "warning" "systemd" "hardening" "Service has limited hardening (${hardening_count} options): ${filename}" "${file}"
    fi
    
    # Check for standard output/error logging
    if echo "${content}" | grep -qiE "StandardOutput=(journal|syslog)"; then
        add_result "pass" "systemd" "logging" "Standard output logging is configured: ${filename}" "${file}"
    fi
}

#------------------------------------------------------------------------------
# Supervisor Configuration Checks
#------------------------------------------------------------------------------

check_supervisor_config() {
    log_debug "Checking Supervisor configuration..."
    
    local config_paths=()
    
    if [[ -n "${SUPERVISOR_CONFIG}" ]]; then
        config_paths+=("${SUPERVISOR_CONFIG}")
    else
        local common_paths=(
            "/etc/supervisor/conf.d"
            "/etc/supervisord.d"
            "${PROJECT_ROOT}/ops/supervisor"
        )
        
        for path in "${common_paths[@]}"; do
            if [[ -d "${path}" ]] || [[ -f "${path}" ]]; then
                config_paths+=("${path}")
            fi
        done
    fi
    
    if [[ ${#config_paths[@]} -eq 0 ]]; then
        add_result "warning" "supervisor" "config_not_found" "No Supervisor configuration files found"
        return
    fi
    
    for config_path in "${config_paths[@]}"; do
        if [[ -d "${config_path}" ]]; then
            while IFS= read -r file; do
                [[ -n "${file}" ]] && audit_supervisor_file "${file}"
            done < <(find "${config_path}" -name "*.conf" -type f 2>/dev/null)
        elif [[ -f "${config_path}" ]]; then
            audit_supervisor_file "${config_path}"
        fi
    done
}

audit_supervisor_file() {
    local file="$1"
    local content
    content=$(cat "${file}" 2>/dev/null) || return
    
    # Check for program sections
    if echo "${content}" | grep -qiE "\[program:"; then
        add_result "pass" "supervisor" "program_config" "Program configuration found" "${file}"
        
        # Check for user directive
        if echo "${content}" | grep -qiE "user=root"; then
            add_result "warning" "supervisor" "user_directive" "Program runs as root" "${file}"
        elif echo "${content}" | grep -qiE "user=\w+"; then
            add_result "pass" "supervisor" "user_directive" "Program runs as non-root user" "${file}"
        fi
        
        # Check for autorestart
        if echo "${content}" | grep -qiE "autorestart=(true|unexpected)"; then
            add_result "pass" "supervisor" "autorestart" "Auto-restart is configured" "${file}"
        fi
        
        # Check for redirect_stderr
        if echo "${content}" | grep -qiE "redirect_stderr=true"; then
            add_result "pass" "supervisor" "stderr_redirect" "Stderr redirect is enabled" "${file}"
        fi
        
        # Check for stdout_logfile
        if echo "${content}" | grep -qiE "stdout_logfile="; then
            add_result "pass" "supervisor" "logging" "Stdout logfile is configured" "${file}"
        fi
        
        # Check for stopwaitsecs
        if echo "${content}" | grep -qiE "stopwaitsecs="; then
            add_result "pass" "supervisor" "graceful_stop" "Graceful stop timeout is configured" "${file}"
        fi
        
        # Check for command
        if echo "${content}" | grep -qiE "command="; then
            add_result "pass" "supervisor" "command" "Command is specified" "${file}"
        fi
    fi
    
    # Check for unix http server
    if echo "${content}" | grep -qiE "\[unix_http_server\]"; then
        if echo "${content}" | grep -qiE "chmod="; then
            add_result "pass" "supervisor" "socket_permissions" "Unix socket permissions are set" "${file}"
        fi
    fi
}

#------------------------------------------------------------------------------
# PHP-FPM Configuration Checks
#------------------------------------------------------------------------------

check_php_fpm_config() {
    log_debug "Checking PHP-FPM configuration..."
    
    local config_paths=(
        "/etc/php/*/fpm/pool.d"
        "/etc/php-fpm.d"
        "/usr/local/etc/php-fpm.d"
    )
    
    local found_config=false
    for path in "${config_paths[@]}"; do
        for fpm_path in ${path}; do
            if [[ -d "${fpm_path}" ]]; then
                found_config=true
                while IFS= read -r file; do
                    [[ -n "${file}" ]] && audit_php_fpm_file "${file}"
                done < <(find "${fpm_path}" -name "*.conf" -type f 2>/dev/null)
            fi
        done
    done
    
    if [[ "${found_config}" == "false" ]]; then
        add_result "warning" "php_fpm" "config_not_found" "No PHP-FPM configuration files found"
    fi
}

audit_php_fpm_file() {
    local file="$1"
    local content
    content=$(cat "${file}" 2>/dev/null) || return
    
    # Check for user directive
    if echo "${content}" | grep -qiE "user\s*=\s*root"; then
        add_result "error" "php_fpm" "user_directive" "PHP-FPM pool runs as root" "${file}"
    elif echo "${content}" | grep -qiE "user\s*=\s*\w+"; then
        add_result "pass" "php_fpm" "user_directive" "PHP-FPM pool runs as non-root user" "${file}"
    fi
    
    # Check for group directive
    if echo "${content}" | grep -qiE "group\s*=\s*\w+"; then
        add_result "pass" "php_fpm" "group_directive" "PHP-FPM pool group is set" "${file}"
    fi
    
    # Check for listen.owner
    if echo "${content}" | grep -qiE "listen\.owner\s*=\s*\w+"; then
        add_result "pass" "php_fpm" "socket_owner" "Socket owner is set" "${file}"
    fi
    
    # Check for listen.group
    if echo "${content}" | grep -qiE "listen\.group\s*=\s*\w+"; then
        add_result "pass" "php_fpm" "socket_group" "Socket group is set" "${file}"
    fi
    
    # Check for listen.mode
    if echo "${content}" | grep -qiE "listen\.mode\s*=\s*06[0-6]0"; then
        add_result "pass" "php_fpm" "socket_mode" "Socket mode is secure" "${file}"
    elif echo "${content}" | grep -qiE "listen\.mode\s*=\s*0666"; then
        add_result "warning" "php_fpm" "socket_mode" "Socket mode is world-writable" "${file}"
    fi
    
    # Check for pm settings
    if echo "${content}" | grep -qiE "pm\s*=\s*(dynamic|static|ondemand)"; then
        add_result "pass" "php_fpm" "pm_manager" "Process manager is configured" "${file}"
    fi
    
    # Check for pm.max_children
    if echo "${content}" | grep -qiE "pm\.max_children\s*=\s*[0-9]+"; then
        add_result "pass" "php_fpm" "pm_max_children" "Max children is set" "${file}"
    fi
    
    # Check for slowlog
    if echo "${content}" | grep -qiE "slowlog\s*=\s*"; then
        add_result "pass" "php_fpm" "slowlog" "Slowlog is configured" "${file}"
    fi
    
    # Check for security.limit_extensions
    if echo "${content}" | grep -qiE "security\.limit_extensions\s*=\s*"; then
        add_result "pass" "php_fpm" "limit_extensions" "PHP extensions are limited" "${file}"
    else
        add_result "warning" "php_fpm" "limit_extensions" "PHP extensions not limited (security.limit_extensions)" "${file}"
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
    
    if [[ ${error_count} -gt 0 ]]; then
        errors_json=$(printf '%s\n' "${ERRORS[@]}" | jq -s '.')
    fi
    
    if [[ ${warning_count} -gt 0 ]]; then
        warnings_json=$(printf '%s\n' "${WARNINGS[@]}" | jq -s '.')
    fi
    
    if [[ ${passed_count} -gt 0 ]]; then
        passed_json=$(printf '%s\n' "${PASSED[@]}" | jq -s '.')
    fi
    
    local config_summary_json="{}"
    local summary_parts=""
    
    if [[ -n "${APACHE_CONFIG_PATHS}" ]]; then
        summary_parts="${summary_parts}\"apache_config_paths\": \"${APACHE_CONFIG_PATHS}\","
    fi
    if [[ -n "${NGINX_CONFIG_PATHS}" ]]; then
        summary_parts="${summary_parts}\"nginx_config_paths\": \"${NGINX_CONFIG_PATHS}\","
    fi
    
    if [[ -n "${summary_parts}" ]]; then
        config_summary_json="{ ${summary_parts%,} }"
        config_summary_json=$(echo "${config_summary_json}" | jq '.')
    fi
    
    # Generate final report
    local report
    report=$(jq -n \
        --arg timestamp "${timestamp}" \
        --argjson errors "${errors_json}" \
        --argjson warnings "${warnings_json}" \
        --argjson passed "${passed_json}" \
        --argjson config_summary "${config_summary_json}" \
        --argjson error_count "${error_count}" \
        --argjson warning_count "${warning_count}" \
        --argjson passed_count "${passed_count}" \
        --argjson exit_code "${exit_code}" \
        '{
            timestamp: $timestamp,
            tool: "config-audit",
            version: "1.0.0",
            summary: {
                total_checks: ($error_count + $warning_count + $passed_count),
                passed: $passed_count,
                warnings: $warning_count,
                errors: $error_count,
                exit_code: $exit_code
            },
            config_summary: $config_summary,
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
            -p|--path)
                PROJECT_ROOT_OVERRIDE="$2"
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
            --apache-config)
                APACHE_CONFIG="$2"
                shift 2
                ;;
            --nginx-config)
                NGINX_CONFIG="$2"
                shift 2
                ;;
            --systemd-dir)
                SYSTEMD_DIR="$2"
                shift 2
                ;;
            --supervisor-config)
                SUPERVISOR_CONFIG="$2"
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
    
    if [[ -n "${PROJECT_ROOT_OVERRIDE}" ]]; then
        PROJECT_ROOT="${PROJECT_ROOT_OVERRIDE}"
    fi
    readonly PROJECT_ROOT
    
    # Check for required tools
    if ! command -v jq &>/dev/null; then
        echo "Error: jq is required but not installed" >&2
        exit 2
    fi
    
    # Run all configuration checks
    check_apache_config
    check_nginx_config
    check_ssl_config
    check_systemd_services
    check_supervisor_config
    check_php_fpm_config
    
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
