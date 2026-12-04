package com.medistockiq;

import jakarta.annotation.PostConstruct;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import javax.sql.DataSource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

@Component
public class DatabaseInitializer {
    private final JdbcTemplate jdbcTemplate;

    public DatabaseInitializer(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    @PostConstruct
    public void initialize() throws SQLException {
        try (Connection connection = jdbcTemplate.getDataSource().getConnection();
             Statement statement = connection.createStatement()) {
            runCreateTable(statement, "CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY AUTOINCREMENT, username VARCHAR(50) UNIQUE NOT NULL, email VARCHAR(100) UNIQUE NOT NULL, password_hash VARCHAR(255) NOT NULL, full_name VARCHAR(100) NOT NULL, role VARCHAR(30) NOT NULL, organization_id INTEGER, organization_type VARCHAR(30), is_active BOOLEAN DEFAULT 1, created_at DATETIME DEFAULT CURRENT_TIMESTAMP)");
            runCreateTable(statement, "CREATE TABLE IF NOT EXISTS hospitals (id INTEGER PRIMARY KEY AUTOINCREMENT, code VARCHAR(20) UNIQUE NOT NULL, name VARCHAR(150) NOT NULL, province VARCHAR(50) NOT NULL, district VARCHAR(50) NOT NULL, facility_type VARCHAR(50) NOT NULL, bed_capacity INTEGER, contact_person VARCHAR(100) NOT NULL, contact_phone VARCHAR(50) NOT NULL, contact_email VARCHAR(100) NOT NULL, is_fictional BOOLEAN DEFAULT 1, created_at DATETIME DEFAULT CURRENT_TIMESTAMP)");
            runCreateTable(statement, "CREATE TABLE IF NOT EXISTS suppliers (id INTEGER PRIMARY KEY AUTOINCREMENT, code VARCHAR(20) UNIQUE NOT NULL, name VARCHAR(150) NOT NULL, categories_supplied TEXT NOT NULL, declared_availability_notes TEXT, min_order_value_usd REAL DEFAULT 0, lead_time_days INTEGER DEFAULT 3, contact_name VARCHAR(100) NOT NULL, contact_phone VARCHAR(50) NOT NULL, contact_email VARCHAR(100) NOT NULL, is_fictional BOOLEAN DEFAULT 1, created_at DATETIME DEFAULT CURRENT_TIMESTAMP)");
            runCreateTable(statement, "CREATE TABLE IF NOT EXISTS sponsors (id INTEGER PRIMARY KEY AUTOINCREMENT, name VARCHAR(150) NOT NULL, sponsor_type VARCHAR(50) NOT NULL, focus_areas TEXT NOT NULL, contact_name VARCHAR(100) NOT NULL, contact_phone VARCHAR(50) NOT NULL, contact_email VARCHAR(100) NOT NULL, total_pledged_usd REAL DEFAULT 0, is_fictional BOOLEAN DEFAULT 1, created_at DATETIME DEFAULT CURRENT_TIMESTAMP)");
            runCreateTable(statement, "CREATE TABLE IF NOT EXISTS products (id INTEGER PRIMARY KEY AUTOINCREMENT, code VARCHAR(30) UNIQUE NOT NULL, name VARCHAR(150) NOT NULL, generic_name VARCHAR(150) NOT NULL, category VARCHAR(50) NOT NULL, dosage_form VARCHAR(50), strength_specification VARCHAR(100), unit_of_measure VARCHAR(30) NOT NULL, default_min_threshold INTEGER DEFAULT 50, target_stock_level INTEGER DEFAULT 200, unit_price_estimate_usd REAL DEFAULT 1.0, requires_expiry_tracking BOOLEAN DEFAULT 1, is_active BOOLEAN DEFAULT 1, created_at DATETIME DEFAULT CURRENT_TIMESTAMP)");
            runCreateTable(statement, "CREATE TABLE IF NOT EXISTS inventory (id INTEGER PRIMARY KEY AUTOINCREMENT, hospital_id INTEGER NOT NULL, product_id INTEGER NOT NULL, current_usable_stock INTEGER NOT NULL DEFAULT 0, total_physical_stock INTEGER NOT NULL DEFAULT 0, min_stock_threshold INTEGER NOT NULL DEFAULT 50, target_stock_level INTEGER NOT NULL DEFAULT 200, avg_daily_consumption REAL, last_updated DATETIME DEFAULT CURRENT_TIMESTAMP)");
            runCreateTable(statement, "CREATE TABLE IF NOT EXISTS inventory_batches (id INTEGER PRIMARY KEY AUTOINCREMENT, inventory_id INTEGER NOT NULL, batch_number VARCHAR(50) NOT NULL, quantity INTEGER NOT NULL DEFAULT 0, initial_quantity INTEGER NOT NULL DEFAULT 0, expiry_date DATETIME, status VARCHAR(30) DEFAULT 'usable', storage_location VARCHAR(100) DEFAULT 'Main Pharmacy Store', received_date DATETIME DEFAULT CURRENT_TIMESTAMP)");
            runCreateTable(statement, "CREATE TABLE IF NOT EXISTS stock_movements (id INTEGER PRIMARY KEY AUTOINCREMENT, hospital_id INTEGER NOT NULL, product_id INTEGER NOT NULL, batch_id INTEGER, movement_type VARCHAR(30) NOT NULL, quantity INTEGER NOT NULL, previous_stock INTEGER NOT NULL, new_stock INTEGER NOT NULL, reason VARCHAR(255) NOT NULL, reference_number VARCHAR(100), performed_by_user_id INTEGER, performed_at DATETIME DEFAULT CURRENT_TIMESTAMP)");
            runCreateTable(statement, "CREATE TABLE IF NOT EXISTS supply_requests (id INTEGER PRIMARY KEY AUTOINCREMENT, request_number VARCHAR(50) UNIQUE NOT NULL, hospital_id INTEGER NOT NULL, requester_user_id INTEGER, status VARCHAR(40) NOT NULL, priority VARCHAR(30) NOT NULL, reason TEXT NOT NULL, estimated_cost_usd REAL DEFAULT 0, created_at DATETIME DEFAULT CURRENT_TIMESTAMP, updated_at DATETIME DEFAULT CURRENT_TIMESTAMP)");
            runCreateTable(statement, "CREATE TABLE IF NOT EXISTS supply_request_items (id INTEGER PRIMARY KEY AUTOINCREMENT, request_id INTEGER NOT NULL, product_id INTEGER NOT NULL, requested_quantity INTEGER NOT NULL, approved_quantity INTEGER DEFAULT 0, fulfilled_quantity INTEGER DEFAULT 0, unit_price_estimate_usd REAL DEFAULT 0)");
            runCreateTable(statement, "CREATE TABLE IF NOT EXISTS supplier_responses (id INTEGER PRIMARY KEY AUTOINCREMENT, request_id INTEGER NOT NULL, supplier_id INTEGER NOT NULL, response_status VARCHAR(40) NOT NULL, declared_available_quantity INTEGER DEFAULT 0, estimated_lead_time_days INTEGER DEFAULT 0, supplier_notes TEXT, responded_at DATETIME DEFAULT CURRENT_TIMESTAMP)");
            runCreateTable(statement, "CREATE TABLE IF NOT EXISTS sponsor_commitments (id INTEGER PRIMARY KEY AUTOINCREMENT, request_id INTEGER NOT NULL, sponsor_id INTEGER NOT NULL, commitment_type VARCHAR(50) NOT NULL, committed_amount_usd REAL DEFAULT 0, notes TEXT, status VARCHAR(40) DEFAULT 'Pledged', created_at DATETIME DEFAULT CURRENT_TIMESTAMP)");
            runCreateTable(statement, "CREATE TABLE IF NOT EXISTS alerts (id INTEGER PRIMARY KEY AUTOINCREMENT, hospital_id INTEGER NOT NULL, product_id INTEGER NOT NULL, alert_type VARCHAR(50) NOT NULL, severity VARCHAR(20) NOT NULL, message VARCHAR(255) NOT NULL, explanation TEXT NOT NULL, recommended_action TEXT NOT NULL, metrics_snapshot JSON, is_resolved BOOLEAN DEFAULT 0, created_at DATETIME DEFAULT CURRENT_TIMESTAMP, resolved_at DATETIME)");
            runCreateTable(statement, "CREATE TABLE IF NOT EXISTS activity_logs (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, user_role VARCHAR(50) NOT NULL, user_name VARCHAR(100) NOT NULL, action_type VARCHAR(50) NOT NULL, entity_type VARCHAR(50) NOT NULL, entity_id VARCHAR(50), details TEXT NOT NULL, timestamp DATETIME DEFAULT CURRENT_TIMESTAMP)");
            runCreateTable(statement, "CREATE TABLE IF NOT EXISTS system_settings (id INTEGER PRIMARY KEY AUTOINCREMENT, key VARCHAR(50) UNIQUE NOT NULL, value VARCHAR(255) NOT NULL, description VARCHAR(255), updated_at DATETIME DEFAULT CURRENT_TIMESTAMP)");

            try (ResultSet rows = statement.executeQuery("SELECT COUNT(*) FROM users")) {
                if (rows.next() && rows.getInt(1) == 0) {
                    seedDemoUsers();
                }
            }
        }
    }

    private void runCreateTable(Statement statement, String sql) throws SQLException {
        statement.execute(sql);
    }

    private void seedDemoUsers() throws SQLException {
        String salt = "medistockiq_salt";
        String[] demoUsers = new String[] {
            "INSERT INTO users (username, email, password_hash, full_name, role, organization_id, organization_type, is_active, created_at) VALUES ('admin', 'admin@medistockiq.demo', ?, 'Kudzai Gumbo', 'admin', 1, 'system', 1, CURRENT_TIMESTAMP)",
            "INSERT INTO users (username, email, password_hash, full_name, role, organization_id, organization_type, is_active, created_at) VALUES ('harare.staff', 'harare.staff@medistockiq.demo', ?, 'Dr. Farai Muringani', 'hospital_staff', 1, 'hospital', 1, CURRENT_TIMESTAMP)",
            "INSERT INTO users (username, email, password_hash, full_name, role, organization_id, organization_type, is_active, created_at) VALUES ('bulawayo.staff', 'bulawayo.staff@medistockiq.demo', ?, 'Sr. Thandeka Ncube', 'hospital_staff', 2, 'hospital', 1, CURRENT_TIMESTAMP)",
            "INSERT INTO users (username, email, password_hash, full_name, role, organization_id, organization_type, is_active, created_at) VALUES ('zimpharma', 'orders@zimpharma.demo', ?, 'Blessing Moyo', 'supplier', 1, 'supplier', 1, CURRENT_TIMESTAMP)",
            "INSERT INTO users (username, email, password_hash, full_name, role, organization_id, organization_type, is_active, created_at) VALUES ('sponsor.resilience', 'partnerships@ahri-health.demo', ?, 'Dr. Amanda Sithole', 'sponsor', 1, 'sponsor', 1, CURRENT_TIMESTAMP)"
        };

        for (String sql : demoUsers) {
            String passwordHash = sha256(salt + "demo123");
            jdbcTemplate.update(sql, passwordHash);
        }
    }

    private static String sha256(String text) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] bytes = digest.digest(text.getBytes());
            StringBuilder sb = new StringBuilder();
            for (byte b : bytes) {
                sb.append(String.format("%02x", b));
            }
            return sb.toString();
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("SHA-256 not available", ex);
        }
    }
}
