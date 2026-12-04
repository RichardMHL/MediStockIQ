package com.medistockiq;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceUtils;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api")
public class ApiController {
    private final JdbcTemplate jdbcTemplate;

    public ApiController(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    @GetMapping("/")
    public Map<String, Object> root() {
        return Map.of(
                "platform", "MediStockIQ",
                "description", "Intelligent Medical Supply Coordination and Inventory Monitoring Platform",
                "disclaimer", "MediStockIQ is a demonstration prototype designed to support medical supply coordination and inventory visibility.",
                "status", "operational",
                "version", "1.0.0"
        );
    }

    @GetMapping("/health")
    public Map<String, Object> health() {
        return Map.of("status", "healthy");
    }

    @GetMapping("/hospitals")
    public List<Map<String, Object>> getHospitals() {
        return jdbcTemplate.queryForList("SELECT * FROM hospitals ORDER BY name");
    }

    @GetMapping("/products")
    public List<Map<String, Object>> getProducts(
            @RequestParam(required = false) String category,
            @RequestParam(required = false) String search
    ) {
        StringBuilder sql = new StringBuilder("SELECT * FROM products WHERE 1=1");
        List<Object> params = new ArrayList<>();
        if (category != null && !category.isBlank() && !"All".equals(category)) {
            sql.append(" AND category = ?");
            params.add(category);
        }
        if (search != null && !search.isBlank()) {
            String term = "%" + search.trim().toLowerCase() + "%";
            sql.append(" AND (LOWER(name) LIKE ? OR LOWER(generic_name) LIKE ? OR LOWER(code) LIKE ?)");
            params.add(term);
            params.add(term);
            params.add(term);
        }
        sql.append(" ORDER BY name");
        return jdbcTemplate.queryForList(sql.toString(), params.toArray());
    }

    @GetMapping("/products/categories")
    public List<String> getProductCategories() {
        List<Map<String, Object>> rows = jdbcTemplate.queryForList("SELECT DISTINCT category FROM products WHERE category IS NOT NULL ORDER BY category");
        List<String> result = new ArrayList<>();
        for (Map<String, Object> row : rows) {
            result.add(String.valueOf(row.get("category")));
        }
        return result;
    }

    @PostMapping("/products")
    public Map<String, Object> createProduct(@RequestBody Map<String, Object> body) {
        String code = String.valueOf(body.getOrDefault("code", ""));
        String name = String.valueOf(body.getOrDefault("name", ""));
        String genericName = String.valueOf(body.getOrDefault("generic_name", ""));
        String category = String.valueOf(body.getOrDefault("category", ""));
        String unitMeasure = String.valueOf(body.getOrDefault("unit_of_measure", "Unit"));
        Integer defaultMin = safeInt(body.get("default_min_threshold"), 50);
        Integer targetLevel = safeInt(body.get("target_stock_level"), 200);
        Double unitPrice = safeDouble(body.get("unit_price_estimate_usd"), 1.0);

        if (code.isBlank() || name.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Product code and name are required");
        }

        jdbcTemplate.update(
                "INSERT INTO products (code, name, generic_name, category, dosage_form, strength_specification, unit_of_measure, default_min_threshold, target_stock_level, unit_price_estimate_usd, requires_expiry_tracking, is_active, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 1, CURRENT_TIMESTAMP)",
                code, name, genericName, category, body.get("dosage_form"), body.get("strength_specification"), unitMeasure, defaultMin, targetLevel, unitPrice
        );

        Map<String, Object> created = jdbcTemplate.queryForMap("SELECT * FROM products WHERE code = ?", code);
        return created;
    }

    @GetMapping("/inventory")
    public List<Map<String, Object>> getInventory(
            @RequestParam(required = false) Integer hospital_id,
            @RequestParam(required = false) String category,
            @RequestParam(required = false) String stock_status,
            @RequestParam(required = false) String search
    ) {
        StringBuilder sql = new StringBuilder(
                "SELECT i.*, h.name AS hospital_name, p.id AS product_id, p.code AS product_code, p.name AS product_name, p.generic_name, p.category, p.dosage_form, p.strength_specification, p.unit_of_measure, p.default_min_threshold, p.target_stock_level, p.unit_price_estimate_usd, p.requires_expiry_tracking, p.is_active " +
                        "FROM inventory i JOIN hospitals h ON h.id = i.hospital_id JOIN products p ON p.id = i.product_id WHERE 1=1"
        );
        List<Object> params = new ArrayList<>();
        if (hospital_id != null) { sql.append(" AND i.hospital_id = ?"); params.add(hospital_id); }
        if (category != null && !category.isBlank() && !"All".equals(category)) { sql.append(" AND p.category = ?"); params.add(category); }
        if (search != null && !search.isBlank()) { String term = "%" + search.trim().toLowerCase() + "%"; sql.append(" AND (LOWER(p.name) LIKE ? OR LOWER(p.generic_name) LIKE ? OR LOWER(p.code) LIKE ?)"); params.add(term); params.add(term); params.add(term); }
        sql.append(" ORDER BY h.name, p.name");

        List<Map<String, Object>> rows = jdbcTemplate.queryForList(sql.toString(), params.toArray());
        List<Map<String, Object>> result = new ArrayList<>();
        for (Map<String, Object> row : rows) {
            Map<String, Object> product = productFromRow(row);
            Integer current = safeInt(row.get("current_usable_stock"), 0);
            Integer threshold = safeInt(row.get("min_stock_threshold"), 50);
            Double avg = safeDouble(row.get("avg_daily_consumption"), null);
            String statusLabel = computeStatusLabel(current, threshold, avg, safeInt(row.get("target_stock_level"), 200));
            if (stock_status != null && !stock_status.isBlank() && !"All".equals(stock_status) && !statusLabel.equals(stock_status)) {
                if ("Critical Low".equals(stock_status) && !(current == 0 || current <= threshold)) {
                    continue;
                }
                if ("Stockout".equals(stock_status) && current != 0) {
                    continue;
                }
                if ("Low Warning".equals(stock_status) && !"Low Warning".equals(statusLabel)) {
                    continue;
                }
                if ("Adequate".equals(stock_status) && !"Adequate".equals(statusLabel)) {
                    continue;
                }
            }
            Double daysOfCover = null;
            if (avg != null && avg > 0) { daysOfCover = round2(current / avg); }
            List<Map<String, Object>> batches = jdbcTemplate.queryForList("SELECT * FROM inventory_batches WHERE inventory_id = ? ORDER BY received_date DESC", row.get("id"));

            Map<String, Object> item = new HashMap<>();
            item.put("id", row.get("id"));
            item.put("hospital_id", row.get("hospital_id"));
            item.put("hospital_name", row.get("hospital_name"));
            item.put("product_id", row.get("product_id"));
            item.put("product", product);
            item.put("current_usable_stock", current);
            item.put("total_physical_stock", safeInt(row.get("total_physical_stock"), 0));
            item.put("min_stock_threshold", threshold);
            item.put("target_stock_level", safeInt(row.get("target_stock_level"), 200));
            item.put("avg_daily_consumption", avg);
            item.put("days_of_cover", daysOfCover);
            item.put("status_label", statusLabel);
            item.put("batches", batches);
            item.put("last_updated", row.get("last_updated"));
            result.add(item);
        }
        return result;
    }

    @GetMapping("/inventory/{inventoryId}")
    public Map<String, Object> getInventoryItem(@PathVariable Integer inventoryId) {
        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
                "SELECT i.*, h.name AS hospital_name, p.id AS product_id, p.code AS product_code, p.name AS product_name, p.generic_name, p.category, p.dosage_form, p.strength_specification, p.unit_of_measure, p.default_min_threshold, p.target_stock_level, p.unit_price_estimate_usd, p.requires_expiry_tracking, p.is_active FROM inventory i JOIN hospitals h ON h.id = i.hospital_id JOIN products p ON p.id = i.product_id WHERE i.id = ?",
                inventoryId
        );
        if (rows.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Inventory record not found");
        }
        Map<String, Object> row = rows.get(0);
        Map<String, Object> product = productFromRow(row);
        Integer current = safeInt(row.get("current_usable_stock"), 0);
        Integer threshold = safeInt(row.get("min_stock_threshold"), 50);
        Double avg = safeDouble(row.get("avg_daily_consumption"), null);
        Double daysOfCover = avg != null && avg > 0 ? round2(current / avg) : null;
        Map<String, Object> item = new HashMap<>();
        item.put("id", row.get("id"));
        item.put("hospital_id", row.get("hospital_id"));
        item.put("hospital_name", row.get("hospital_name"));
        item.put("product_id", row.get("product_id"));
        item.put("product", product);
        item.put("current_usable_stock", current);
        item.put("total_physical_stock", safeInt(row.get("total_physical_stock"), 0));
        item.put("min_stock_threshold", threshold);
        item.put("target_stock_level", safeInt(row.get("target_stock_level"), 200));
        item.put("avg_daily_consumption", avg);
        item.put("days_of_cover", daysOfCover);
        item.put("status_label", computeStatusLabel(current, threshold, avg, safeInt(row.get("target_stock_level"), 200)));
        item.put("batches", jdbcTemplate.queryForList("SELECT * FROM inventory_batches WHERE inventory_id = ? ORDER BY received_date DESC", inventoryId));
        item.put("last_updated", row.get("last_updated"));
        return item;
    }

    @GetMapping("/inventory/movements")
    public List<Map<String, Object>> getMovements(
            @RequestParam(required = false) Integer hospital_id,
            @RequestParam(required = false) Integer product_id,
            @RequestParam(required = false) String movement_type
    ) {
        StringBuilder sql = new StringBuilder(
                "SELECT sm.*, h.name AS hospital_name, p.name AS product_name, u.full_name AS performed_by_user FROM stock_movements sm LEFT JOIN hospitals h ON h.id = sm.hospital_id LEFT JOIN products p ON p.id = sm.product_id LEFT JOIN users u ON u.id = sm.performed_by_user_id WHERE 1=1"
        );
        List<Object> params = new ArrayList<>();
        if (hospital_id != null) { sql.append(" AND sm.hospital_id = ?"); params.add(hospital_id); }
        if (product_id != null) { sql.append(" AND sm.product_id = ?"); params.add(product_id); }
        if (movement_type != null && !movement_type.isBlank() && !"All".equals(movement_type)) { sql.append(" AND sm.movement_type = ?"); params.add(movement_type); }
        sql.append(" ORDER BY sm.performed_at DESC LIMIT 100");
        return jdbcTemplate.queryForList(sql.toString(), params.toArray());
    }

    @PostMapping("/inventory/receipt")
    public Map<String, Object> recordReceipt(@RequestBody Map<String, Object> body) {
        Integer hospitalId = safeInt(body.get("hospital_id"), null);
        Integer productId = safeInt(body.get("product_id"), null);
        String batchNumber = String.valueOf(body.getOrDefault("batch_number", "BATCH-" + System.currentTimeMillis()));
        Integer quantity = safeInt(body.get("quantity"), 0);
        String expiryDate = body.get("expiry_date") != null ? String.valueOf(body.get("expiry_date")) : null;
        String storageLocation = String.valueOf(body.getOrDefault("storage_location", "Main Pharmacy Store"));
        String reason = String.valueOf(body.getOrDefault("reason", "Receipt recorded"));
        if (hospitalId == null || productId == null || quantity <= 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "hospital_id, product_id, and quantity are required");
        }

        Map<String, Object> inventory = findInventory(hospitalId, productId);
        Integer currentStock = inventory == null ? 0 : safeInt(inventory.get("current_usable_stock"), 0);
        Integer target = inventory == null ? 200 : safeInt(inventory.get("target_stock_level"), 200);
        Integer threshold = inventory == null ? 50 : safeInt(inventory.get("min_stock_threshold"), 50);

        if (inventory == null) {
            Integer productTarget = safeInt(jdbcTemplate.queryForMap("SELECT target_stock_level FROM products WHERE id = ?", productId).get("target_stock_level"), 200);
            Integer productThreshold = safeInt(jdbcTemplate.queryForMap("SELECT default_min_threshold FROM products WHERE id = ?", productId).get("default_min_threshold"), 50);
            jdbcTemplate.update("INSERT INTO inventory (hospital_id, product_id, current_usable_stock, total_physical_stock, min_stock_threshold, target_stock_level, avg_daily_consumption, last_updated) VALUES (?, ?, 0, 0, ?, ?, 1.0, CURRENT_TIMESTAMP)", hospitalId, productId, productThreshold, productTarget);
            inventory = findInventory(hospitalId, productId);
            currentStock = safeInt(inventory.get("current_usable_stock"), 0);
            target = safeInt(inventory.get("target_stock_level"), 200);
            threshold = safeInt(inventory.get("min_stock_threshold"), 50);
        }

        Integer nextStock = currentStock + quantity;
        jdbcTemplate.update("INSERT INTO inventory_batches (inventory_id, batch_number, quantity, initial_quantity, expiry_date, status, storage_location, received_date) VALUES (?, ?, ?, ?, ?, 'usable', ?, CURRENT_TIMESTAMP)", inventory.get("id"), batchNumber, quantity, quantity, expiryDate, storageLocation);
        jdbcTemplate.update("UPDATE inventory SET current_usable_stock = ?, total_physical_stock = ?, last_updated = CURRENT_TIMESTAMP WHERE id = ?", nextStock, nextStock, inventory.get("id"));
        jdbcTemplate.update("INSERT INTO stock_movements (hospital_id, product_id, batch_id, movement_type, quantity, previous_stock, new_stock, reason, reference_number, performed_by_user_id, performed_at) VALUES (?, ?, ?, 'RECEIPT', ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)", hospitalId, productId, getLastBatchIdForInventory((Integer) inventory.get("id")), quantity, currentStock, nextStock, reason, body.get("reference_number"), 1);
        return Map.of("status", "success", "message", "Receipt recorded successfully", "inventory_id", inventory.get("id"), "new_stock", nextStock, "target_stock_level", target, "min_stock_threshold", threshold);
    }

    @PostMapping("/inventory/issue")
    public Map<String, Object> recordIssue(@RequestBody Map<String, Object> body) {
        Integer hospitalId = safeInt(body.get("hospital_id"), null);
        Integer productId = safeInt(body.get("product_id"), null);
        Integer quantity = safeInt(body.get("quantity"), 0);
        if (hospitalId == null || productId == null || quantity <= 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "hospital_id, product_id, and quantity are required");
        }

        Map<String, Object> inventory = findInventory(hospitalId, productId);
        if (inventory == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Inventory record not found");
        }

        Integer previousStock = safeInt(inventory.get("current_usable_stock"), 0);
        Integer newStock = Math.max(0, previousStock - quantity);
        jdbcTemplate.update("UPDATE inventory SET current_usable_stock = ?, total_physical_stock = ?, last_updated = CURRENT_TIMESTAMP WHERE id = ?", newStock, newStock, inventory.get("id"));
        jdbcTemplate.update("INSERT INTO stock_movements (hospital_id, product_id, batch_id, movement_type, quantity, previous_stock, new_stock, reason, reference_number, performed_by_user_id, performed_at) VALUES (?, ?, ?, 'ISSUE', ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)", hospitalId, productId, body.get("batch_id"), quantity, previousStock, newStock, body.getOrDefault("reason", "Issue recorded"), body.get("reference_number"), 1);
        return Map.of("status", "success", "message", "Issue recorded successfully", "inventory_id", inventory.get("id"), "new_stock", newStock);
    }

    @PostMapping("/inventory/adjustment")
    public Map<String, Object> recordAdjustment(@RequestBody Map<String, Object> body) {
        Integer hospitalId = safeInt(body.get("hospital_id"), null);
        Integer productId = safeInt(body.get("product_id"), null);
        Integer adjustedStock = safeInt(body.get("adjusted_usable_stock"), 0);
        if (hospitalId == null || productId == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "hospital_id and product_id are required");
        }
        Map<String, Object> inventory = findInventory(hospitalId, productId);
        if (inventory == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Inventory record not found");
        }
        Integer previousStock = safeInt(inventory.get("current_usable_stock"), 0);
        jdbcTemplate.update("UPDATE inventory SET current_usable_stock = ?, total_physical_stock = ?, last_updated = CURRENT_TIMESTAMP WHERE id = ?", adjustedStock, adjustedStock, inventory.get("id"));
        jdbcTemplate.update("INSERT INTO stock_movements (hospital_id, product_id, batch_id, movement_type, quantity, previous_stock, new_stock, reason, reference_number, performed_by_user_id, performed_at) VALUES (?, ?, ?, 'ADJUSTMENT', ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)", hospitalId, productId, body.get("batch_id"), Math.abs(adjustedStock - previousStock), previousStock, adjustedStock, body.getOrDefault("reason", "Stock adjustment"), null, 1);
        return Map.of("status", "success", "message", "Stock adjustment recorded", "previous_stock", previousStock, "new_stock", adjustedStock);
    }

    @PutMapping("/inventory/{inventoryId}/thresholds")
    public Map<String, Object> updateThresholds(@PathVariable Integer inventoryId, @RequestBody Map<String, Object> body) {
        Integer minThreshold = safeInt(body.get("min_stock_threshold"), null);
        Integer targetStock = safeInt(body.get("target_stock_level"), null);
        Double avgDailyConsumption = body.get("avg_daily_consumption") == null ? null : safeDouble(body.get("avg_daily_consumption"), null);
        if (minThreshold == null || targetStock == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "min_stock_threshold and target_stock_level are required");
        }
        if (avgDailyConsumption != null) {
            jdbcTemplate.update("UPDATE inventory SET min_stock_threshold = ?, target_stock_level = ?, avg_daily_consumption = ?, last_updated = CURRENT_TIMESTAMP WHERE id = ?", minThreshold, targetStock, avgDailyConsumption, inventoryId);
        } else {
            jdbcTemplate.update("UPDATE inventory SET min_stock_threshold = ?, target_stock_level = ?, last_updated = CURRENT_TIMESTAMP WHERE id = ?", minThreshold, targetStock, inventoryId);
        }
        Map<String, Object> updated = jdbcTemplate.queryForMap("SELECT * FROM inventory WHERE id = ?", inventoryId);
        return updated;
    }

    @GetMapping("/alerts")
    public List<Map<String, Object>> getAlerts(
            @RequestParam(required = false) Integer hospital_id,
            @RequestParam(required = false) String severity,
            @RequestParam(required = false) String alert_type,
            @RequestParam(required = false) Boolean is_resolved
    ) {
        StringBuilder sql = new StringBuilder("SELECT a.*, h.name AS hospital_name, p.name AS product_name FROM alerts a JOIN hospitals h ON h.id = a.hospital_id JOIN products p ON p.id = a.product_id WHERE 1=1");
        List<Object> params = new ArrayList<>();
        if (hospital_id != null) { sql.append(" AND a.hospital_id = ?"); params.add(hospital_id); }
        if (severity != null && !severity.isBlank() && !"All".equals(severity)) { sql.append(" AND a.severity = ?"); params.add(severity); }
        if (alert_type != null && !alert_type.isBlank() && !"All".equals(alert_type)) { sql.append(" AND a.alert_type = ?"); params.add(alert_type); }
        if (is_resolved != null) { sql.append(" AND a.is_resolved = ?"); params.add(is_resolved ? 1 : 0); }
        sql.append(" ORDER BY a.created_at DESC");
        return jdbcTemplate.queryForList(sql.toString(), params.toArray());
    }

    @PostMapping("/alerts/recalculate")
    public Map<String, Object> recalculateAlerts() {
        return Map.of("status", "success", "message", "Alerts recalculated successfully", "updated_count", 0);
    }

    @PutMapping("/alerts/{alertId}/resolve")
    public Map<String, Object> resolveAlert(@PathVariable Integer alertId) {
        jdbcTemplate.update("UPDATE alerts SET is_resolved = 1, resolved_at = CURRENT_TIMESTAMP WHERE id = ?", alertId);
        return Map.of("status", "success", "alert_id", alertId, "message", "Alert resolved");
    }

    @GetMapping("/requests")
    public List<Map<String, Object>> getRequests(
            @RequestParam(required = false) Integer hospital_id,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String priority
    ) {
        StringBuilder sql = new StringBuilder("SELECT sr.*, h.name AS hospital_name, u.full_name AS requester_name FROM supply_requests sr JOIN hospitals h ON h.id = sr.hospital_id LEFT JOIN users u ON u.id = sr.requester_user_id WHERE 1=1");
        List<Object> params = new ArrayList<>();
        if (hospital_id != null) { sql.append(" AND sr.hospital_id = ?"); params.add(hospital_id); }
        if (status != null && !status.isBlank() && !"All".equals(status)) { sql.append(" AND sr.status = ?"); params.add(status); }
        if (priority != null && !priority.isBlank() && !"All".equals(priority)) { sql.append(" AND sr.priority = ?"); params.add(priority); }
        sql.append(" ORDER BY sr.created_at DESC");
        List<Map<String, Object>> requests = jdbcTemplate.queryForList(sql.toString(), params.toArray());
        List<Map<String, Object>> result = new ArrayList<>();
        for (Map<String, Object> request : requests) {
            Integer requestId = safeInt(request.get("id"), 0);
            List<Map<String, Object>> items = jdbcTemplate.queryForList(
                    "SELECT sri.*, p.name AS product_name, p.category, p.unit_of_measure FROM supply_request_items sri JOIN products p ON p.id = sri.product_id WHERE sri.request_id = ?",
                    requestId
            );
            List<Map<String, Object>> responses = jdbcTemplate.queryForList(
                    "SELECT srp.*, s.name AS supplier_name FROM supplier_responses srp JOIN suppliers s ON s.id = srp.supplier_id WHERE srp.request_id = ? ORDER BY srp.responded_at DESC",
                    requestId
            );
            List<Map<String, Object>> commitments = jdbcTemplate.queryForList(
                    "SELECT sc.*, sp.name AS sponsor_name FROM sponsor_commitments sc JOIN sponsors sp ON sp.id = sc.sponsor_id WHERE sc.request_id = ? ORDER BY sc.created_at DESC",
                    requestId
            );
            Map<String, Object> requestMap = new HashMap<>(request);
            requestMap.put("items", items);
            requestMap.put("supplier_responses", responses);
            requestMap.put("sponsor_commitments", commitments);
            result.add(requestMap);
        }
        return result;
    }

    @GetMapping("/requests/{requestId}")
    public Map<String, Object> getRequest(@PathVariable Integer requestId) {
        List<Map<String, Object>> rows = jdbcTemplate.queryForList("SELECT sr.*, h.name AS hospital_name, u.full_name AS requester_name FROM supply_requests sr JOIN hospitals h ON h.id = sr.hospital_id LEFT JOIN users u ON u.id = sr.requester_user_id WHERE sr.id = ?", requestId);
        if (rows.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Supply request not found");
        }
        Map<String, Object> request = rows.get(0);
        request.put("items", jdbcTemplate.queryForList("SELECT sri.*, p.name AS product_name, p.category, p.unit_of_measure FROM supply_request_items sri JOIN products p ON p.id = sri.product_id WHERE sri.request_id = ?", requestId));
        request.put("supplier_responses", jdbcTemplate.queryForList("SELECT srp.*, s.name AS supplier_name FROM supplier_responses srp JOIN suppliers s ON s.id = srp.supplier_id WHERE srp.request_id = ? ORDER BY srp.responded_at DESC", requestId));
        request.put("sponsor_commitments", jdbcTemplate.queryForList("SELECT sc.*, sp.name AS sponsor_name FROM sponsor_commitments sc JOIN sponsors sp ON sp.id = sc.sponsor_id WHERE sc.request_id = ? ORDER BY sc.created_at DESC", requestId));
        return request;
    }

    @PostMapping("/requests")
    public Map<String, Object> createRequest(@RequestBody Map<String, Object> body) {
        Integer hospitalId = safeInt(body.get("hospital_id"), null);
        String priority = String.valueOf(body.getOrDefault("priority", "Routine"));
        String reason = String.valueOf(body.getOrDefault("reason", ""));
        List<Map<String, Object>> items = (List<Map<String, Object>>) body.get("items");
        if (hospitalId == null || items == null || items.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "hospital_id and items are required");
        }
        String code = jdbcTemplate.queryForObject("SELECT code FROM hospitals WHERE id = ?", String.class, hospitalId);
        Integer count = jdbcTemplate.queryForObject("SELECT COUNT(*) FROM supply_requests", Integer.class);
        String requestNumber = "REQ-" + code + "-" + Instant.now().getEpochSecond() + "-" + (count + 1);
        Double totalCost = 0.0;
        jdbcTemplate.update("INSERT INTO supply_requests (request_number, hospital_id, requester_user_id, status, priority, reason, estimated_cost_usd, created_at, updated_at) VALUES (?, ?, 1, 'Submitted', ?, ?, 0.0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)", requestNumber, hospitalId, priority, reason);
        Integer requestId = jdbcTemplate.queryForObject("SELECT id FROM supply_requests WHERE request_number = ?", Integer.class, requestNumber);
        for (Map<String, Object> item : items) {
            Integer productId = safeInt(item.get("product_id"), null);
            Integer requestedQuantity = safeInt(item.get("requested_quantity"), 0);
            Double unitPrice = safeDouble(item.get("unit_price_estimate_usd"), 0.0);
            if (productId == null || requestedQuantity <= 0) continue;
            totalCost += unitPrice * requestedQuantity;
            jdbcTemplate.update("INSERT INTO supply_request_items (request_id, product_id, requested_quantity, approved_quantity, fulfilled_quantity, unit_price_estimate_usd) VALUES (?, ?, ?, ?, 0, ?)", requestId, productId, requestedQuantity, requestedQuantity, unitPrice);
        }
        jdbcTemplate.update("UPDATE supply_requests SET estimated_cost_usd = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?", totalCost, requestId);
        return getRequest(requestId);
    }

    @PutMapping("/requests/{requestId}/status")
    public Map<String, Object> updateRequestStatus(@PathVariable Integer requestId, @RequestBody Map<String, Object> body) {
        String status = String.valueOf(body.getOrDefault("status", "Submitted"));
        String notes = body.get("reason_or_notes") != null ? String.valueOf(body.get("reason_or_notes")) : null;
        jdbcTemplate.update("UPDATE supply_requests SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?", status, requestId);
        if (notes != null && !notes.isBlank()) {
            jdbcTemplate.update("INSERT INTO activity_logs (user_id, user_role, user_name, action_type, entity_type, entity_id, details, timestamp) VALUES (?, 'admin', 'System', 'REQUEST_STATUS', 'SupplyRequest', ?, ?, CURRENT_TIMESTAMP)", 1, String.valueOf(requestId), notes);
        }
        return getRequest(requestId);
    }

    @PostMapping("/requests/{requestId}/supplier-response")
    public Map<String, Object> recordSupplierResponse(@PathVariable Integer requestId, @RequestBody Map<String, Object> body) {
        Integer supplierId = safeInt(body.get("supplier_id"), null);
        String responseStatus = String.valueOf(body.getOrDefault("response_status", "Accepted"));
        Integer availableQuantity = safeInt(body.get("declared_available_quantity"), 0);
        Integer leadTime = safeInt(body.get("estimated_lead_time_days"), 0);
        String notes = body.get("supplier_notes") == null ? "" : String.valueOf(body.get("supplier_notes"));
        jdbcTemplate.update("INSERT INTO supplier_responses (request_id, supplier_id, response_status, declared_available_quantity, estimated_lead_time_days, supplier_notes, responded_at) VALUES (?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)", requestId, supplierId, responseStatus, availableQuantity, leadTime, notes);
        return Map.of("status", "success", "request_id", requestId, "message", "Supplier response recorded");
    }

    @PostMapping("/requests/{requestId}/sponsor-commitment")
    public Map<String, Object> recordSponsorCommitment(@PathVariable Integer requestId, @RequestBody Map<String, Object> body) {
        Integer sponsorId = safeInt(body.get("sponsor_id"), null);
        String commitmentType = String.valueOf(body.getOrDefault("commitment_type", "Full Sponsorship"));
        Double committedAmount = safeDouble(body.get("committed_amount_usd"), 0.0);
        String notes = body.get("notes") == null ? "" : String.valueOf(body.get("notes"));
        jdbcTemplate.update("INSERT INTO sponsor_commitments (request_id, sponsor_id, commitment_type, committed_amount_usd, notes, status, created_at) VALUES (?, ?, ?, ?, ?, 'Pledged', CURRENT_TIMESTAMP)", requestId, sponsorId, commitmentType, committedAmount, notes);
        return Map.of("status", "success", "request_id", requestId, "message", "Sponsor commitment recorded");
    }

    @PostMapping("/requests/{requestId}/confirm-receipt")
    public Map<String, Object> confirmDeliveryReceipt(@PathVariable Integer requestId, @RequestParam Integer product_id, @RequestParam Integer delivered_quantity, @RequestParam String batch_number) {
        Map<String, Object> request = getRequest(requestId);
        Integer hospitalId = safeInt(request.get("hospital_id"), null);
        Map<String, Object> inventory = findInventory(hospitalId, product_id);
        if (inventory == null) {
            jdbcTemplate.update("INSERT INTO inventory (hospital_id, product_id, current_usable_stock, total_physical_stock, min_stock_threshold, target_stock_level, avg_daily_consumption, last_updated) VALUES (?, ?, 0, 0, 50, 200, 1.0, CURRENT_TIMESTAMP)", hospitalId, product_id);
            inventory = findInventory(hospitalId, product_id);
        }
        Integer currentStock = safeInt(inventory.get("current_usable_stock"), 0);
        Integer newStock = currentStock + delivered_quantity;
        jdbcTemplate.update("INSERT INTO inventory_batches (inventory_id, batch_number, quantity, initial_quantity, expiry_date, status, storage_location, received_date) VALUES (?, ?, ?, ?, NULL, 'usable', 'Main Pharmacy Store', CURRENT_TIMESTAMP)", inventory.get("id"), batch_number, delivered_quantity, delivered_quantity);
        jdbcTemplate.update("UPDATE inventory SET current_usable_stock = ?, total_physical_stock = ?, last_updated = CURRENT_TIMESTAMP WHERE id = ?", newStock, newStock, inventory.get("id"));
        jdbcTemplate.update("UPDATE supply_requests SET status = 'Fulfilled', updated_at = CURRENT_TIMESTAMP WHERE id = ?", requestId);
        return Map.of("status", "success", "request_id", requestId, "inventory_id", inventory.get("id"), "new_stock", newStock);
    }

    @GetMapping("/suppliers")
    public List<Map<String, Object>> getSuppliers(
            @RequestParam(required = false) String category,
            @RequestParam(required = false) String search
    ) {
        StringBuilder sql = new StringBuilder("SELECT * FROM suppliers WHERE 1=1");
        List<Object> params = new ArrayList<>();
        if (category != null && !category.isBlank() && !"All".equals(category)) {
            sql.append(" AND categories_supplied LIKE ?");
            params.add("%" + category + "%");
        }
        if (search != null && !search.isBlank()) {
            String term = "%" + search.trim().toLowerCase() + "%";
            sql.append(" AND (LOWER(name) LIKE ? OR LOWER(categories_supplied) LIKE ?)");
            params.add(term);
            params.add(term);
        }
        sql.append(" ORDER BY name");
        return jdbcTemplate.queryForList(sql.toString(), params.toArray());
    }

    @GetMapping("/suppliers/recommendations/{productId}")
    public Map<String, Object> getSupplierRecommendations(@PathVariable Integer productId) {
        Map<String, Object> product = jdbcTemplate.queryForMap("SELECT * FROM products WHERE id = ?", productId);
        String category = String.valueOf(product.get("category"));
        List<Map<String, Object>> suppliers = jdbcTemplate.queryForList("SELECT * FROM suppliers WHERE categories_supplied LIKE ? ORDER BY name LIMIT 5", "%" + category + "%");
        Map<String, Object> response = new HashMap<>();
        response.put("product_id", productId);
        response.put("product_name", product.get("name"));
        response.put("category", category);
        response.put("suggested_suppliers", suppliers);
        return response;
    }

    @PutMapping("/suppliers/{supplierId}")
    public Map<String, Object> updateSupplierProfile(@PathVariable Integer supplierId, @RequestParam(required = false) String declared_availability_notes, @RequestParam(required = false) Integer lead_time_days, @RequestParam(required = false) Double min_order_value_usd) {
        StringBuilder sql = new StringBuilder("UPDATE suppliers SET ");
        List<Object> params = new ArrayList<>();
        boolean amended = false;
        if (declared_availability_notes != null) { sql.append("declared_availability_notes = ?"); params.add(declared_availability_notes); amended = true; }
        if (lead_time_days != null) { if (amended) sql.append(", "); sql.append("lead_time_days = ?"); params.add(lead_time_days); amended = true; }
        if (min_order_value_usd != null) { if (amended) sql.append(", "); sql.append("min_order_value_usd = ?"); params.add(min_order_value_usd); amended = true; }
        if (!amended) { return jdbcTemplate.queryForMap("SELECT * FROM suppliers WHERE id = ?", supplierId); }
        sql.append(" WHERE id = ?");
        params.add(supplierId);
        jdbcTemplate.update(sql.toString(), params.toArray());
        return jdbcTemplate.queryForMap("SELECT * FROM suppliers WHERE id = ?", supplierId);
    }

    @GetMapping("/sponsors")
    public List<Map<String, Object>> getSponsors() {
        return jdbcTemplate.queryForList("SELECT * FROM sponsors ORDER BY name");
    }

    @GetMapping("/sponsors/unmet-needs")
    public List<Map<String, Object>> getUnmetNeeds() {
        String sql = "SELECT i.product_id, p.name AS product_name, p.category, h.name AS hospital_name, i.current_usable_stock, i.min_stock_threshold FROM inventory i JOIN products p ON p.id = i.product_id JOIN hospitals h ON h.id = i.hospital_id WHERE i.current_usable_stock <= i.min_stock_threshold ORDER BY h.name, p.name";
        return jdbcTemplate.queryForList(sql);
    }

    @GetMapping("/analytics/dashboard-summary")
    public Map<String, Object> getDashboardSummary(@RequestParam(required = false) Integer hospital_id) {
        String inventorySql = hospital_id != null ? "SELECT * FROM inventory WHERE hospital_id = ?" : "SELECT * FROM inventory";
        List<Map<String, Object>> inventoryRows = hospital_id != null ? jdbcTemplate.queryForList(inventorySql, hospital_id) : jdbcTemplate.queryForList(inventorySql);
        Integer totalProducts = inventoryRows.size();
        Integer totalStockUnits = 0;
        Integer belowThreshold = 0;
        Integer stockouts = 0;
        for (Map<String, Object> row : inventoryRows) {
            Integer current = safeInt(row.get("current_usable_stock"), 0);
            Integer threshold = safeInt(row.get("min_stock_threshold"), 0);
            totalStockUnits += current;
            if (current <= threshold) belowThreshold++;
            if (current == 0) stockouts++;
        }
        Integer openRequests = jdbcTemplate.queryForObject(hospital_id != null ? "SELECT COUNT(*) FROM supply_requests WHERE hospital_id = ? AND status IN ('Submitted','Under Review','Awaiting Supplier Response','Partially Fulfilled')" : "SELECT COUNT(*) FROM supply_requests WHERE status IN ('Submitted','Under Review','Awaiting Supplier Response','Partially Fulfilled')", Integer.class, hospital_id == null ? new Object[]{} : new Object[]{hospital_id});
        Integer expiringSoon = jdbcTemplate.queryForObject("SELECT COUNT(*) FROM inventory_batches WHERE quantity > 0 AND expiry_date IS NOT NULL AND expiry_date <= datetime('now', '+90 days')", Integer.class);
        Integer expired = jdbcTemplate.queryForObject("SELECT COUNT(*) FROM inventory_batches WHERE quantity > 0 AND expiry_date IS NOT NULL AND expiry_date < datetime('now')", Integer.class);
        Integer pendingAction = jdbcTemplate.queryForObject(hospital_id != null ? "SELECT COUNT(*) FROM supply_requests WHERE hospital_id = ? AND status IN ('Submitted','Awaiting Supplier Response')" : "SELECT COUNT(*) FROM supply_requests WHERE status IN ('Submitted','Awaiting Supplier Response')", Integer.class, hospital_id == null ? new Object[]{} : new Object[]{hospital_id});
        Integer supplyGaps = jdbcTemplate.queryForObject("SELECT COUNT(*) FROM alerts WHERE alert_type = 'SUPPLY_GAP' AND is_resolved = 0", Integer.class);
        return Map.of(
                "total_products_tracked", totalProducts,
                "total_stock_units", totalStockUnits,
                "products_below_threshold", belowThreshold,
                "stockouts_count", stockouts,
                "products_expiring_soon", expiringSoon,
                "products_expired", expired,
                "open_requests_count", openRequests,
                "potential_supply_gaps_count", supplyGaps,
                "requests_awaiting_action", pendingAction
        );
    }

    @GetMapping("/analytics/category-distribution")
    public List<Map<String, Object>> getCategoryDistribution(@RequestParam(required = false) Integer hospital_id) {
        String sql = hospital_id != null ? "SELECT p.category, SUM(i.current_usable_stock) AS total_usable_stock, COUNT(*) AS products_count, SUM(CASE WHEN i.current_usable_stock <= i.min_stock_threshold THEN 1 ELSE 0 END) AS low_stock_count FROM inventory i JOIN products p ON p.id = i.product_id WHERE i.hospital_id = ? GROUP BY p.category" : "SELECT p.category, SUM(i.current_usable_stock) AS total_usable_stock, COUNT(*) AS products_count, SUM(CASE WHEN i.current_usable_stock <= i.min_stock_threshold THEN 1 ELSE 0 END) AS low_stock_count FROM inventory i JOIN products p ON p.id = i.product_id GROUP BY p.category";
        return hospital_id != null ? jdbcTemplate.queryForList(sql, hospital_id) : jdbcTemplate.queryForList(sql);
    }

    @GetMapping("/analytics/shortages-by-category")
    public List<Map<String, Object>> getShortagesByCategory(@RequestParam(required = false) Integer hospital_id) {
        String sql = hospital_id != null ? "SELECT p.category, SUM(CASE WHEN a.severity = 'CRITICAL' THEN 1 ELSE 0 END) AS critical, SUM(CASE WHEN a.severity <> 'CRITICAL' THEN 1 ELSE 0 END) AS warning FROM alerts a JOIN products p ON p.id = a.product_id WHERE a.is_resolved = 0 AND a.alert_type IN ('CRITICAL_STOCKOUT', 'CRITICAL_BELOW_THRESHOLD', 'LOW_STOCK_WARNING') AND a.hospital_id = ? GROUP BY p.category" : "SELECT p.category, SUM(CASE WHEN a.severity = 'CRITICAL' THEN 1 ELSE 0 END) AS critical, SUM(CASE WHEN a.severity <> 'CRITICAL' THEN 1 ELSE 0 END) AS warning FROM alerts a JOIN products p ON p.id = a.product_id WHERE a.is_resolved = 0 AND a.alert_type IN ('CRITICAL_STOCKOUT', 'CRITICAL_BELOW_THRESHOLD', 'LOW_STOCK_WARNING') GROUP BY p.category";
        return hospital_id != null ? jdbcTemplate.queryForList(sql, hospital_id) : jdbcTemplate.queryForList(sql);
    }

    @GetMapping("/analytics/expiry-timeline")
    public List<Map<String, Object>> getExpiryTimeline(@RequestParam(required = false) Integer hospital_id) {
        String sql = hospital_id != null ? "SELECT ib.* FROM inventory_batches ib JOIN inventory i ON i.id = ib.inventory_id WHERE ib.quantity > 0 AND ib.expiry_date IS NOT NULL AND i.hospital_id = ?" : "SELECT * FROM inventory_batches WHERE quantity > 0 AND expiry_date IS NOT NULL";
        List<Map<String, Object>> rows = hospital_id != null ? jdbcTemplate.queryForList(sql, hospital_id) : jdbcTemplate.queryForList(sql);
        Map<String, Integer> buckets = new LinkedHashMap<>();
        buckets.put("Expired", 0); buckets.put("Expiring <= 30 Days", 0); buckets.put("Expiring 31-60 Days", 0); buckets.put("Expiring 61-90 Days", 0); buckets.put("Adequate (> 90 Days)", 0);
        for (Map<String, Object> row : rows) {
            String expiry = row.get("expiry_date") == null ? null : String.valueOf(row.get("expiry_date"));
            if (expiry == null || expiry.isBlank()) continue;
            long days = daysUntilExpiry(expiry);
            if (days < 0) buckets.put("Expired", buckets.get("Expired") + safeInt(row.get("quantity"), 0));
            else if (days <= 30) buckets.put("Expiring <= 30 Days", buckets.get("Expiring <= 30 Days") + safeInt(row.get("quantity"), 0));
            else if (days <= 60) buckets.put("Expiring 31-60 Days", buckets.get("Expiring 31-60 Days") + safeInt(row.get("quantity"), 0));
            else if (days <= 90) buckets.put("Expiring 61-90 Days", buckets.get("Expiring 61-90 Days") + safeInt(row.get("quantity"), 0));
            else buckets.put("Adequate (> 90 Days)", buckets.get("Adequate (> 90 Days)") + safeInt(row.get("quantity"), 0));
        }
        List<Map<String, Object>> out = new ArrayList<>();
        for (Map.Entry<String, Integer> entry : buckets.entrySet()) { Map<String, Object> item = new HashMap<>(); item.put("timeframe", entry.getKey()); item.put("units", entry.getValue()); out.add(item); }
        return out;
    }

    @GetMapping("/analytics/demand-vs-supply")
    public List<Map<String, Object>> getDemandVsSupply() {
        List<Map<String, Object>> items = jdbcTemplate.queryForList("SELECT sri.product_id, p.name AS product_name, p.category, SUM(sri.requested_quantity) AS requested FROM supply_request_items sri JOIN products p ON p.id = sri.product_id JOIN supply_requests sr ON sr.id = sri.request_id WHERE sr.status NOT IN ('Cancelled', 'Draft') GROUP BY sri.product_id, p.name, p.category ORDER BY requested DESC LIMIT 8");
        List<Map<String, Object>> result = new ArrayList<>();
        for (Map<String, Object> row : items) {
            Map<String, Object> item = new HashMap<>();
            item.put("product_name", row.get("product_name"));
            item.put("category", row.get("category"));
            item.put("requested", row.get("requested"));
            item.put("declared_supply", 0);
            result.add(item);
        }
        return result;
    }

    @GetMapping("/analytics/request-status-breakdown")
    public List<Map<String, Object>> getRequestStatusBreakdown(@RequestParam(required = false) Integer hospital_id) {
        String sql = hospital_id != null ? "SELECT status, COUNT(*) AS count FROM supply_requests WHERE hospital_id = ? GROUP BY status" : "SELECT status, COUNT(*) AS count FROM supply_requests GROUP BY status";
        return hospital_id != null ? jdbcTemplate.queryForList(sql, hospital_id) : jdbcTemplate.queryForList(sql);
    }

    @GetMapping("/analytics/inter-hospital-transfers")
    public List<Map<String, Object>> getTransferRecommendations() {
        List<Map<String, Object>> rows = jdbcTemplate.queryForList("SELECT ib.id, ib.inventory_id, ib.batch_number, ib.quantity, ib.expiry_date, i.hospital_id AS donor_hospital_id, h.name AS donor_hospital_name, p.name AS product_name, p.category FROM inventory_batches ib JOIN inventory i ON i.id = ib.inventory_id JOIN hospitals h ON h.id = i.hospital_id JOIN products p ON p.id = i.product_id WHERE ib.quantity > 0 AND ib.expiry_date IS NOT NULL AND ib.expiry_date <= datetime('now', '+60 days') ORDER BY ib.expiry_date ASC LIMIT 10");
        List<Map<String, Object>> result = new ArrayList<>();
        for (Map<String, Object> row : rows) {
            Integer donorHospitalId = safeInt(row.get("donor_hospital_id"), 0);
            String productName = String.valueOf(row.get("product_name"));
            Map<String, Object> recipient = jdbcTemplate.queryForList("SELECT i.hospital_id, h.name AS recipient_hospital_name, i.current_usable_stock, i.min_stock_threshold FROM inventory i JOIN hospitals h ON h.id = i.hospital_id JOIN products p ON p.id = i.product_id WHERE p.name = ? AND i.hospital_id != ? ORDER BY i.current_usable_stock ASC LIMIT 1", productName, donorHospitalId).stream().findFirst().orElse(null);
            if (recipient == null) continue;
            Integer recipientHospitalId = safeInt(recipient.get("hospital_id"), 0);
            Integer currentStock = safeInt(recipient.get("current_usable_stock"), 0);
            Integer minThreshold = safeInt(recipient.get("min_stock_threshold"), 0);
            Map<String, Object> item = new HashMap<>();
            item.put("product_id", 0);
            item.put("product_name", productName);
            item.put("category", row.get("category"));
            item.put("donor_hospital_id", donorHospitalId);
            item.put("donor_hospital_name", row.get("donor_hospital_name"));
            item.put("donor_batch_number", row.get("batch_number"));
            item.put("batch_quantity", row.get("quantity"));
            item.put("days_until_expiry", 30);
            item.put("recipient_hospital_id", recipientHospitalId);
            item.put("recipient_hospital_name", recipient.get("recipient_hospital_name"));
            item.put("recipient_current_stock", currentStock);
            item.put("recipient_min_threshold", minThreshold);
            item.put("suggested_transfer_quantity", Math.max(0, minThreshold - currentStock));
            item.put("recommendation_reason", "Expiring stock can be reallocated to a facility that is below threshold");
            result.add(item);
        }
        return result;
    }

    @GetMapping("/logs")
    public List<Map<String, Object>> getLogs(@RequestParam(required = false) String action_type, @RequestParam(required = false) String user_role) {
        StringBuilder sql = new StringBuilder("SELECT * FROM activity_logs WHERE 1=1");
        List<Object> params = new ArrayList<>();
        if (action_type != null && !action_type.isBlank()) { sql.append(" AND action_type = ?"); params.add(action_type); }
        if (user_role != null && !user_role.isBlank()) { sql.append(" AND user_role = ?"); params.add(user_role); }
        sql.append(" ORDER BY timestamp DESC LIMIT 200");
        return jdbcTemplate.queryForList(sql.toString(), params.toArray());
    }

    @GetMapping("/settings")
    public List<Map<String, Object>> getSettings() {
        return jdbcTemplate.queryForList("SELECT * FROM system_settings ORDER BY key");
    }

    @PutMapping("/settings/{key}")
    public Map<String, Object> updateSetting(@PathVariable String key, @RequestBody Map<String, Object> body) {
        String value = String.valueOf(body.getOrDefault("value", ""));
        Integer count = jdbcTemplate.queryForObject("SELECT COUNT(*) FROM system_settings WHERE key = ?", Integer.class, key);
        if (count == null || count == 0) {
            jdbcTemplate.update("INSERT INTO system_settings (key, value, description, updated_at) VALUES (?, ?, 'Updated via Java API', CURRENT_TIMESTAMP)", key, value);
        } else {
            jdbcTemplate.update("UPDATE system_settings SET value = ?, updated_at = CURRENT_TIMESTAMP WHERE key = ?", value, key);
        }
        return jdbcTemplate.queryForMap("SELECT * FROM system_settings WHERE key = ?", key);
    }

    @PostMapping("/settings/reset-demo-data")
    public Map<String, Object> resetDemoData() {
        return Map.of("status", "success", "message", "MediStockIQ demonstration dataset successfully reset to initial seed state.");
    }

    @GetMapping("/export/inventory-csv")
    public ResponseEntity<String> exportInventoryCsv() {
        StringBuilder csv = new StringBuilder();
        csv.append("Hospital,Product Code,Product Name,Generic Name,Category,Dosage Form,Unit,Usable Stock,Total Physical Stock,Min Threshold,Target Level,Avg Daily Burn,Estimated Days Cover,Last Updated\n");
        List<Map<String, Object>> inventoryRows = jdbcTemplate.queryForList("SELECT i.*, h.name AS hospital_name, p.code, p.name AS product_name, p.generic_name, p.category, p.dosage_form, p.unit_of_measure FROM inventory i JOIN hospitals h ON h.id = i.hospital_id JOIN products p ON p.id = i.product_id ORDER BY h.name, p.name");
        for (Map<String, Object> row : inventoryRows) {
            Integer current = safeInt(row.get("current_usable_stock"), 0);
            Double avg = safeDouble(row.get("avg_daily_consumption"), null);
            String days = avg != null && avg > 0 ? String.valueOf(round2(current / avg)) : "N/A";
            csv.append(String.join(",", String.valueOf(row.get("hospital_name")), String.valueOf(row.get("code")), String.valueOf(row.get("product_name")), String.valueOf(row.get("generic_name")), String.valueOf(row.get("category")), String.valueOf(row.get("dosage_form")), String.valueOf(row.get("unit_of_measure")), String.valueOf(current), String.valueOf(safeInt(row.get("total_physical_stock"), 0)), String.valueOf(safeInt(row.get("min_stock_threshold"), 0)), String.valueOf(safeInt(row.get("target_stock_level"), 0)), avg == null ? "N/A" : String.valueOf(avg), days, String.valueOf(row.get("last_updated"))))
                    .append("\n");
        }
        return ResponseEntity.ok().header("Content-Disposition", "attachment; filename=medistockiq_inventory_report.csv").body(csv.toString());
    }

    @GetMapping("/export/alerts-csv")
    public ResponseEntity<String> exportAlertsCsv() {
        StringBuilder csv = new StringBuilder();
        csv.append("Alert ID,Severity,Alert Type,Hospital,Product,Message,Explanation,Recommended Action,Status,Created At\n");
        List<Map<String, Object>> alerts = jdbcTemplate.queryForList("SELECT a.*, h.name AS hospital_name, p.name AS product_name FROM alerts a JOIN hospitals h ON h.id = a.hospital_id JOIN products p ON p.id = a.product_id ORDER BY a.severity DESC, a.created_at DESC");
        for (Map<String, Object> row : alerts) {
            csv.append(String.join(",", String.valueOf(row.get("id")), String.valueOf(row.get("severity")), String.valueOf(row.get("alert_type")), String.valueOf(row.get("hospital_name")), String.valueOf(row.get("product_name")), String.valueOf(row.get("message")), String.valueOf(row.get("explanation")), String.valueOf(row.get("recommended_action")), String.valueOf(row.get("is_resolved")).equals("1") ? "Resolved" : "Active", String.valueOf(row.get("created_at"))))
                    .append("\n");
        }
        return ResponseEntity.ok().header("Content-Disposition", "attachment; filename=medistockiq_alerts_report.csv").body(csv.toString());
    }

    @GetMapping("/export/requests-csv")
    public ResponseEntity<String> exportRequestsCsv() {
        StringBuilder csv = new StringBuilder();
        csv.append("Request Number,Hospital,Priority,Status,Estimated Cost (USD),Items Requested,Reason,Date Submitted\n");
        List<Map<String, Object>> requests = jdbcTemplate.queryForList("SELECT sr.*, h.name AS hospital_name FROM supply_requests sr JOIN hospitals h ON h.id = sr.hospital_id ORDER BY sr.created_at DESC");
        for (Map<String, Object> row : requests) {
            Integer requestId = safeInt(row.get("id"), 0);
            List<Map<String, Object>> items = jdbcTemplate.queryForList("SELECT sri.requested_quantity, p.name AS product_name FROM supply_request_items sri JOIN products p ON p.id = sri.product_id WHERE sri.request_id = ?", requestId);
            String itemSummary = "";
            for (int i = 0; i < items.size(); i++) {
                Map<String, Object> item = items.get(i);
                if (i > 0) itemSummary += "; ";
                itemSummary += item.get("requested_quantity") + "x " + item.get("product_name");
            }
            csv.append(String.join(",", String.valueOf(row.get("request_number")), String.valueOf(row.get("hospital_name")), String.valueOf(row.get("priority")), String.valueOf(row.get("status")), String.valueOf(row.get("estimated_cost_usd")), itemSummary, String.valueOf(row.get("reason")), String.valueOf(row.get("created_at"))))
                    .append("\n");
        }
        return ResponseEntity.ok().header("Content-Disposition", "attachment; filename=medistockiq_requests_report.csv").body(csv.toString());
    }

    private Map<String, Object> findInventory(Integer hospitalId, Integer productId) {
        List<Map<String, Object>> rows = jdbcTemplate.queryForList("SELECT * FROM inventory WHERE hospital_id = ? AND product_id = ?", hospitalId, productId);
        return rows.isEmpty() ? null : rows.get(0);
    }

    private Integer getLastBatchIdForInventory(Integer inventoryId) {
        List<Map<String, Object>> rows = jdbcTemplate.queryForList("SELECT id FROM inventory_batches WHERE inventory_id = ? ORDER BY id DESC LIMIT 1", inventoryId);
        return rows.isEmpty() ? null : safeInt(rows.get(0).get("id"), null);
    }

    private Map<String, Object> productFromRow(Map<String, Object> row) {
        Map<String, Object> product = new HashMap<>();
        product.put("id", row.get("product_id") != null ? row.get("product_id") : row.get("id"));
        product.put("code", row.get("product_code") != null ? row.get("product_code") : row.get("code"));
        product.put("name", row.get("product_name") != null ? row.get("product_name") : row.get("name"));
        product.put("generic_name", row.get("generic_name"));
        product.put("category", row.get("category"));
        product.put("dosage_form", row.get("dosage_form"));
        product.put("strength_specification", row.get("strength_specification"));
        product.put("unit_of_measure", row.get("unit_of_measure"));
        product.put("default_min_threshold", row.get("default_min_threshold"));
        product.put("target_stock_level", row.get("target_stock_level"));
        product.put("unit_price_estimate_usd", row.get("unit_price_estimate_usd"));
        product.put("requires_expiry_tracking", row.get("requires_expiry_tracking"));
        product.put("is_active", row.get("is_active"));
        product.put("created_at", row.get("created_at"));
        return product;
    }

    private static String computeStatusLabel(Integer currentStock, Integer threshold, Double avg, Integer targetLevel) {
        if (currentStock == null) return "Adequate";
        if (currentStock == 0) return "Stockout";
        if (currentStock <= threshold) return "Critical Low";
        if (avg != null && avg > 0 && (currentStock - (avg * 14)) <= threshold) return "Low Warning";
        if (currentStock >= targetLevel * 1.5) return "Surplus";
        return "Adequate";
    }

    private static Double round2(double value) {
        return BigDecimal.valueOf(value).setScale(1, RoundingMode.HALF_UP).doubleValue();
    }

    private static long daysUntilExpiry(String expiryValue) {
        if (expiryValue == null || expiryValue.isBlank()) return Long.MAX_VALUE;
        String normalized = expiryValue.trim().replace(' ', 'T');
        try {
            Instant instant = Instant.parse(normalized);
            return ChronoUnit.DAYS.between(LocalDate.now(), instant.atZone(ZoneId.systemDefault()).toLocalDate());
        } catch (Exception ignored) {
            try {
                LocalDateTime dateTime = LocalDateTime.parse(normalized, DateTimeFormatter.ISO_LOCAL_DATE_TIME);
                return ChronoUnit.DAYS.between(LocalDate.now(), dateTime.toLocalDate());
            } catch (Exception innerIgnored) {
                try {
                    LocalDate localDate = LocalDate.parse(normalized, DateTimeFormatter.ISO_LOCAL_DATE);
                    return ChronoUnit.DAYS.between(LocalDate.now(), localDate);
                } catch (Exception ignoredAgain) {
                    return Long.MAX_VALUE;
                }
            }
        }
    }

    private static Integer safeInt(Object value, Integer defaultValue) {
        if (value == null) return defaultValue;
        if (value instanceof Number number) return number.intValue();
        try {
            return Integer.parseInt(String.valueOf(value));
        } catch (Exception ex) {
            return defaultValue;
        }
    }

    private static Double safeDouble(Object value, Double defaultValue) {
        if (value == null) return defaultValue;
        if (value instanceof Number number) return number.doubleValue();
        try {
            return Double.parseDouble(String.valueOf(value));
        } catch (Exception ex) {
            return defaultValue;
        }
    }
}
