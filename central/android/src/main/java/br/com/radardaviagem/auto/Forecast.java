package br.com.radardaviagem.auto;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.URL;
import java.time.Instant;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Locale;

import javax.net.ssl.HttpsURLConnection;

record Forecast(long at, long until, String leg, Integer score, String level,
                String point, String reason, boolean partial, List<Site> points, List<Integer> path) {
    record Site(String name, double lat, double lon, Integer score) {}

    private static final String URL_FEED =
            "https://mateussfernandess.github.io/radar-da-viagem/estrada.json";
    private static final DateTimeFormatter BRT = DateTimeFormatter.ofPattern("HH:mm 'BRT'", Locale.ROOT)
            .withZone(ZoneOffset.ofHours(-3));

    String clock() { return BRT.format(Instant.ofEpochMilli(at)); }

    boolean current(long now) { return at <= now && now < until; }

    static Forecast fetch() throws IOException, JSONException {
        HttpsURLConnection conn = (HttpsURLConnection) new URL(URL_FEED).openConnection();
        conn.setConnectTimeout(8000);
        conn.setReadTimeout(8000);
        conn.setInstanceFollowRedirects(false);
        conn.setUseCaches(false);
        conn.setRequestProperty("Cache-Control", "no-cache");
        conn.setRequestProperty("Accept", "application/json");
        try {
            if (conn.getResponseCode() != 200) throw new IOException("Resposta indisponível");
            try (InputStream in = conn.getInputStream()) {
                ByteArrayOutputStream bytes = new ByteArrayOutputStream();
                byte[] chunk = new byte[4096];
                for (int n; (n = in.read(chunk)) != -1;) {
                    if (bytes.size() + n > 65536) throw new IOException("Resposta excessiva");
                    bytes.write(chunk, 0, n);
                }
                return parse(bytes.toString("UTF-8"), System.currentTimeMillis());
            }
        } finally {
            conn.disconnect();
        }
    }

    static Forecast parse(String raw, long now) throws JSONException {
        JSONObject root = new JSONObject(raw);
        require(integer(root.get("v")) == 1 && "Próximas 3 h".equals(root.get("window")));
        long at = integer(root.get("at")), until = integer(root.get("until"));
        require(at > 0 && until > at && until - at <= 90 * 60000L && at <= now && now < until);
        String leg = label(root, "leg"), reason = label(root, "reason"), level = label(root, "level");
        require(root.get("partial") instanceof Boolean && root.get("point") instanceof String);
        boolean partial = root.getBoolean("partial");
        String point = root.getString("point");
        Integer score = score(root.get("score"));
        JSONArray rows = root.getJSONArray("points");
        require(rows.length() <= 128);
        List<Site> points = new ArrayList<>();
        int peak = -1;
        boolean found = false;
        for (int i = 0; i < rows.length(); i++) {
            JSONObject row = rows.getJSONObject(i);
            String name = label(row, "name");
            double lat = number(row.get("lat")), lon = number(row.get("lon"));
            // Include eastern Minas Gerais while accepting the previous feed during rollout.
            require(lat >= -25 && lat <= -14 && lon >= -58 && lon <= -42);
            Integer value = score(row.get("score"));
            if (value == null) require(partial);
            else {
                peak = Math.max(peak, value);
                if (name.equals(point) && value.equals(score)) found = true;
            }
            points.add(new Site(name, lat, lon, value));
        }
        // A loop may pass the same junction twice. Older feeds and single-day
        // forecasts already list the points in travel order.
        List<Integer> path = new ArrayList<>();
        if (root.has("path")) {
            JSONArray indices = root.getJSONArray("path");
            require(indices.length() > 0 && indices.length() <= 256);
            for (int i = 0; i < indices.length(); i++) {
                long index = integer(indices.get(i));
                require(index >= 0 && index < points.size());
                path.add((int) index);
            }
        } else {
            for (int i = 0; i < points.size(); i++) path.add(i);
        }
        if (score == null) {
            require(partial && point.isEmpty() && level.equals("Sem dados") && peak < 30);
            points.clear(); // Não mostrar marcadores de risco baixo se o agregado for inconclusivo.
            path.clear();
        } else {
            require(found && peak == score && (!partial || score >= 30));
            String expected = score >= 80 ? "Muito alto" : score >= 55 ? "Alto"
                    : score >= 30 ? "Moderado" : "Baixo";
            require(level.equals(expected));
        }
        return new Forecast(at, until, leg, score, level, point, reason, partial,
                Collections.unmodifiableList(points), Collections.unmodifiableList(path));
    }

    private static String label(JSONObject row, String key) throws JSONException {
        Object value = row.get(key);
        require(value instanceof String && !value.toString().trim().isEmpty()
                && value.toString().length() <= 80 && !value.toString().matches("(?s).*\\p{Cntrl}.*"));
        return (String) value;
    }

    private static double number(Object value) throws JSONException {
        require(value instanceof Number);
        return ((Number) value).doubleValue();
    }

    private static long integer(Object value) throws JSONException {
        double n = number(value);
        require(n == (long) n);
        return (long) n;
    }

    private static Integer score(Object value) throws JSONException {
        if (value == JSONObject.NULL) return null;
        long n = integer(value);
        require(n >= 0 && n <= 100);
        return (int) n;
    }

    private static void require(boolean valid) throws JSONException {
        if (!valid) throw new JSONException("Dados inválidos ou vencidos");
    }
}
