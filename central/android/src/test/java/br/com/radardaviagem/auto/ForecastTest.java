package br.com.radardaviagem.auto;

import static org.junit.Assert.*;

import org.json.JSONException;
import org.json.JSONArray;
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
        {"v":1,"at":1800000000000,"until":1800005400000,"leg":"São Paulo → Ouro Preto",
         "window":"Próximas 3 h","score":65,"level":"Alto","point":"Ouro Preto",
         "reason":"Trovoadas","partial":false,"points":[
           {"name":"São Paulo","lat":-23.55,"lon":-46.63,"score":30},
           {"name":"Ouro Preto","lat":-20.38,"lon":-43.50,"score":65}]}
        """;

    @Test public void honorsClockAndExpiry() throws JSONException {
        Forecast f = Forecast.parse(VALID, AT);
        assertEquals("05:00 BRT", f.clock());
        assertEquals(Integer.valueOf(65), f.score());
        assertEquals("Ouro Preto", f.point());
        assertEquals(-43.50, f.points().get(1).lon(), 0.0001);
        assertTrue(f.current(f.until() - 1));
        assertFalse(f.current(f.until()));
        assertThrows(JSONException.class, () -> Forecast.parse(VALID, AT - 1));
        assertThrows(JSONException.class, () -> Forecast.parse(VALID, f.until()));
        reject(VALID.replace("1800005400000", "1800005400001"));
    }

    @Test public void followsTheReturnWithoutDuplicatingReadings() throws JSONException {
        assertEquals(java.util.List.of(0,1), Forecast.parse(VALID, AT).path());
        JSONObject loop = new JSONObject(VALID).put("path", new JSONArray("[0,1,0]"));
        Forecast f = Forecast.parse(loop.toString(), AT);
        assertEquals(2, f.points().size());
        assertEquals(java.util.List.of(0,1,0), f.path());
        for (String bad : new String[]{"[]", "[0,2]", "[-1]", "[1.1]", "[\"1\"]"}) {
            reject(loop.put("path", new JSONArray(bad)).toString());
        }
    }

    @Test public void rejectsContradictionsAndCoercion() throws JSONException {
        JSONObject root = new JSONObject(VALID);
        reject(root.put("score", 55).toString());
        reject(root.put("score", "65").toString());
        reject(root.put("score", 65).put("point", "São Paulo").toString());
        reject(VALID.replace("Alto", "Baixo"));
        reject(VALID.replace("false", "\"false\""));
        reject(VALID.replace("-46.63", "-20.4"));
        reject(VALID.replace("-43.50", "-41.9"));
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
        assertTrue(f.path().isEmpty());
        reject(unknown.put("partial", false).toString());
    }

    private static void reject(String value) {
        assertThrows(JSONException.class, () -> Forecast.parse(value, AT));
    }
}
