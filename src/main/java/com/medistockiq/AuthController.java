package com.medistockiq;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Instant;
import java.util.Base64;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/auth")
public class AuthController {
    private static final String SALT = "medistockiq_salt";
    private static final String SECRET_KEY = System.getenv().getOrDefault("MEDISTOCKIQ_SECRET_KEY", "medistockiq-fictional-demo-secret-key-2026");
    private final JdbcTemplate jdbcTemplate;
    private final ObjectMapper objectMapper = new ObjectMapper();

    public AuthController(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    @GetMapping("/demo-accounts")
    public List<Map<String, Object>> getDemoAccounts() {
        return List.of(
                Map.of(
                        "role", "admin",
                        "username", "admin",
                        "password", "demo123",
                        "name", "Kudzai Gumbo",
                        "organization", "System Administrator",
                        "description", "Full access to all facilities, settings, alerts, and management"
                ),
                Map.of(
                        "role", "hospital_staff",
                        "username", "harare.staff",
                        "password", "demo123",
                        "name", "Dr. Farai Muringani",
                        "organization", "Harare Central Referral Teaching Hospital",
                        "description", "Manage hospital inventory, issue/receive stock, submit requisitions"
                ),
                Map.of(
                        "role", "hospital_staff",
                        "username", "bulawayo.staff",
                        "password", "demo123",
                        "name", "Sr. Thandeka Ncube",
                        "organization", "Bulawayo Metropolitan District Hospital",
                        "description", "Monitor local district stock, identify critical shortages"
                ),
                Map.of(
                        "role", "supplier",
                        "username", "zimpharma",
                        "password", "demo123",
                        "name", "Blessing Moyo",
                        "organization", "ZimPharma Logistics Ltd",
                        "description", "Review incoming hospital requests, declare availability & lead times"
                ),
                Map.of(
                        "role", "sponsor",
                        "username", "sponsor.resilience",
                        "password", "demo123",
                        "name", "Dr. Amanda Sithole",
                        "organization", "African Healthcare Resilience Initiative",
                        "description", "Explore cross-hospital supply gaps and record support commitments"
                )
        );
    }

    @PostMapping("/login")
    public Map<String, Object> login(@RequestBody Map<String, Object> credentials) {
        String username = String.valueOf(credentials.getOrDefault("username", "")).trim();
        String password = String.valueOf(credentials.getOrDefault("password", ""));

        Map<String, Object> userRow = getUserByUsername(username);
        if (userRow == null || !verifyPassword(password, (String) userRow.get("password_hash"))) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Incorrect username or password");
        }

        Map<String, Object> payload = new HashMap<>();
        payload.put("sub", username);
        payload.put("role", userRow.get("role"));
        payload.put("org_id", userRow.get("organization_id"));
        payload.put("org_type", userRow.get("organization_type"));
        payload.put("exp", Instant.now().plusSeconds(86400).toString());

        String token = createToken(payload);
        jdbcTemplate.update(
                "INSERT INTO activity_logs (user_id, user_role, user_name, action_type, entity_type, entity_id, details, timestamp) VALUES (?, ?, ?, 'LOGIN', 'User', ?, 'User logged in successfully.', CURRENT_TIMESTAMP)",
                userRow.get("id"), userRow.get("role"), userRow.get("full_name"), userRow.get("id")
        );

        Map<String, Object> response = new HashMap<>();
        response.put("access_token", token);
        response.put("token_type", "bearer");
        response.put("user", mapUser(userRow));
        return response;
    }

    @PostMapping("/demo-login/{accountKey}")
    public Map<String, Object> demoLogin(@PathVariable String accountKey) {
        Map<String, String> mapping = new HashMap<>();
        mapping.put("admin", "admin");
        mapping.put("harare", "harare.staff");
        mapping.put("bulawayo", "bulawayo.staff");
        mapping.put("gweru", "gweru.staff");
        mapping.put("mutare", "mutare.staff");
        mapping.put("supplier", "zimpharma");
        mapping.put("zimpharma", "zimpharma");
        mapping.put("chitungwiza", "chitungwiza");
        mapping.put("sponsor", "sponsor.resilience");
        mapping.put("resilience", "sponsor.resilience");
        mapping.put("ght", "sponsor.ght");

        String targetUsername = mapping.getOrDefault(accountKey.toLowerCase(), accountKey);
        Map<String, Object> userRow = getUserByUsername(targetUsername);
        if (userRow == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Demo account not found");
        }

        Map<String, Object> payload = new HashMap<>();
        payload.put("sub", userRow.get("username"));
        payload.put("role", userRow.get("role"));
        payload.put("org_id", userRow.get("organization_id"));
        payload.put("org_type", userRow.get("organization_type"));
        payload.put("exp", Instant.now().plusSeconds(86400).toString());

        String token = createToken(payload);
        jdbcTemplate.update(
                "INSERT INTO activity_logs (user_id, user_role, user_name, action_type, entity_type, entity_id, details, timestamp) VALUES (?, ?, ?, 'DEMO_SWITCH', 'User', ?, 'Switched persona via demo login.', CURRENT_TIMESTAMP)",
                userRow.get("id"), userRow.get("role"), userRow.get("full_name"), userRow.get("id")
        );

        Map<String, Object> response = new HashMap<>();
        response.put("access_token", token);
        response.put("token_type", "bearer");
        response.put("user", mapUser(userRow));
        return response;
    }

    @GetMapping("/me")
    public Map<String, Object> getCurrentUserProfile(@RequestHeader(value = "Authorization", required = false) String authorization) {
        Map<String, Object> payload = parseToken(authorization, true);
        String username = (String) payload.get("sub");
        Map<String, Object> userRow = getUserByUsername(username);
        if (userRow == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Could not validate credentials");
        }
        return mapUser(userRow);
    }

    private Map<String, Object> getUserByUsername(String username) {
        try {
            String sql = "SELECT * FROM users WHERE username = ?";
            List<Map<String, Object>> rows = jdbcTemplate.queryForList(sql, username);
            return rows.isEmpty() ? null : rows.get(0);
        } catch (Exception ex) {
            return null;
        }
    }

    private boolean verifyPassword(String plainPassword, String storedHash) {
        return hashPassword(plainPassword).equals(storedHash);
    }

    private String hashPassword(String password) {
        return sha256(SALT + password);
    }

    private Map<String, Object> mapUser(Map<String, Object> row) {
        Map<String, Object> output = new HashMap<>();
        output.put("id", row.get("id"));
        output.put("username", row.get("username"));
        output.put("email", row.get("email"));
        output.put("full_name", row.get("full_name"));
        output.put("role", row.get("role"));
        output.put("organization_id", row.get("organization_id"));
        output.put("organization_type", row.get("organization_type"));
        output.put("is_active", row.get("is_active"));
        output.put("created_at", row.get("created_at"));
        return output;
    }

    private String createToken(Map<String, Object> payload) {
        try {
            String payloadJson = objectMapper.writeValueAsString(payload);
            String encodedPayload = Base64.getUrlEncoder().withoutPadding().encodeToString(payloadJson.getBytes(StandardCharsets.UTF_8));
            String signature = hmacSha256(SECRET_KEY, encodedPayload);
            return encodedPayload + "." + signature;
        } catch (Exception ex) {
            throw new IllegalStateException("Unable to create token", ex);
        }
    }

    private Map<String, Object> parseToken(String authorizationHeader, boolean requireBearer) {
        if (authorizationHeader == null || authorizationHeader.isBlank()) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Missing Authorization header");
        }
        String[] parts = authorizationHeader.trim().split(" ");
        if (parts.length != 2 || !"Bearer".equalsIgnoreCase(parts[0])) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid Authorization header");
        }

        String token = parts[1];
        String[] tokenParts = token.split("\\.");
        if (tokenParts.length != 2) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid token format");
        }
        String payload = tokenParts[0];
        String expectedSignature = hmacSha256(SECRET_KEY, payload);
        if (!expectedSignature.equals(tokenParts[1])) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Token signature mismatch");
        }
        try {
            String decoded = new String(Base64.getUrlDecoder().decode(payload), StandardCharsets.UTF_8);
            return objectMapper.readValue(decoded, new TypeReference<Map<String, Object>>() {});
        } catch (Exception ex) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Token could not be decoded");
        }
    }

    private static String hmacSha256(String secret, String raw) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            SecretKeySpec secretKeySpec = new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256");
            mac.init(secretKeySpec);
            byte[] bytes = mac.doFinal(raw.getBytes(StandardCharsets.UTF_8));
            StringBuilder hex = new StringBuilder();
            for (byte b : bytes) {
                hex.append(String.format("%02x", b));
            }
            return hex.toString();
        } catch (Exception ex) {
            throw new IllegalStateException("Unable to create HMAC", ex);
        }
    }

    private static String sha256(String text) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] bytes = digest.digest(text.getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder();
            for (byte b : bytes) {
                sb.append(String.format("%02x", b));
            }
            return sb.toString();
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("SHA-256 unavailable", ex);
        }
    }
}
