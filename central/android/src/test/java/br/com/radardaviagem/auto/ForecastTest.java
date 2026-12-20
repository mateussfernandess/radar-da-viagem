package br.com.radardaviagem.auto;

import static org.junit.Assert.*;

import org.json.JSONException;
import org.json.JSONObject;
import org.junit.Test;

public class ForecastTest {
    @Test public void publishedFeedLoadsInCar() throws Exception {
        try (var stream = ForecastTest.class.getResourceAsStream("/estrada.json")) {
            org.junit.Assume.assumeNotNull(stream);
            String json = new String(stream.readAllBytes(), java.nio.charset.StandardCharsets.UTF_8);
            long now = System.currentTimeMillis();
            Forecast f = Forecast.parse(json, now);
            assertTrue(f.current(now));
            assertTrue(f.score() == null ? f.partial() : !f.points().isEmpty());
        }
    }

    private static final long AT = 1_800_000_000_000L;
    private static final String VALID = """
        {"v":1,"at":1800000000000,"until":1800005400000,"leg":"Jataí → Ponta Porã",
         "window":"Próximas 3 h","score":65,"level":"Alto","point":"Ponte do rio Dourados",
         "reason":"Trovoadas","partial":false,"points":[
           {"name":"Campo Grande","lat":-20.4,"lon":-54.5,"score":30},
           {"name":"Ponte do rio Dourados","lat":-22.11311,"lon":-55.51122,"score":65}]}
        """;

    @Test public void honorsClockAndExpiry() throws JSONException {
        Forecast f = Forecast.parse(VALID, AT);
        assertEquals("05:00 BRT", f.clock());
        assertEquals(Integer.valueOf(65), f.score());
        assertEquals("Ponte do rio Dourados", f.point());
        assertTrue(f.current(f.until() - 1));
        assertFalse(f.current(f.until()));
        assertThrows(JSONException.class, () -> Forecast.parse(VALID, AT - 1));
        assertThrows(JSONException.class, () -> Forecast.parse(VALID, f.until()));
        reject(VALID.replace("1800005400000", "1800005400001"));
    }

    @Test public void rejectsContradictionsAndCoercion() throws JSONException {
        JSONObject root = new JSONObject(VALID);
        reject(root.put("score", 55).toString());
        reject(root.put("score", "65").toString());
        reject(root.put("score", 65).put("point", "Campo Grande").toString());
        reject(VALID.replace("Alto", "Baixo"));
        reject(VALID.replace("false", "\"false\""));
        reject(VALID.replace("-54.5", "-20.4"));
        reject(VALID.replace("65", "101"));
        reject(VALID.replace("65", "65.5"));
        reject(VALID.replace("3 h", "6 h"));
        reject(VALID.replace("\"v\":1", "\"v\":2"));
        reject(VALID.replace("\"partial\":false,", ""));
    }

    @Test public void missingPointRequiresPartial() throws JSONException {
        String missing = VALID.replace(":30}", ":null}");
        reject(missing);
        Forecast f = Forecast.parse(missing.replace("false", "true"), AT);
        assertTrue(f.partial());
        assertNull(f.points().get(0).score());
        assertEquals(Integer.valueOf(65), f.score());
    }

    @Test public void incompleteLowRiskIsUnknown() throws JSONException {
        String weak = VALID.replace(":30}", ":null}").replace("65", "12")
                .replace("Alto", "Baixo").replace("false", "true");
        reject(weak);
        JSONObject unknown = new JSONObject(weak).put("score", JSONObject.NULL)
                .put("level", "Sem dados").put("point", "").put("reason", "Sem previsão");
        Forecast f = Forecast.parse(unknown.toString(), AT);
        assertNull(f.score());
        assertTrue(f.points().isEmpty());
        reject(unknown.put("partial", false).toString());
    }

    private static void reject(String value) {
        assertThrows(JSONException.class, () -> Forecast.parse(value, AT));
    }
}
