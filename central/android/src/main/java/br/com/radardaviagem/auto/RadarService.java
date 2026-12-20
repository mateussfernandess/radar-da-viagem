package br.com.radardaviagem.auto;

import android.content.Intent;
import android.content.res.Configuration;
import android.os.Handler;
import android.os.Looper;

import androidx.car.app.AppManager;
import androidx.car.app.CarAppService;
import androidx.car.app.CarContext;
import androidx.car.app.Screen;
import androidx.car.app.Session;
import androidx.car.app.model.Action;
import androidx.car.app.model.CarIcon;
import androidx.car.app.model.Header;
import androidx.car.app.model.Pane;
import androidx.car.app.model.PaneTemplate;
import androidx.car.app.model.Row;
import androidx.car.app.model.Template;
import androidx.car.app.navigation.model.MapWithContentTemplate;
import androidx.car.app.validation.HostValidator;
import androidx.core.graphics.drawable.IconCompat;
import androidx.lifecycle.DefaultLifecycleObserver;
import androidx.lifecycle.LifecycleOwner;

import org.json.JSONException;

import java.io.IOException;
import java.util.Objects;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public final class RadarService extends CarAppService {
    @Override public HostValidator createHostValidator() {
        return new HostValidator.Builder(this)
                .addAllowedHosts(androidx.car.app.R.array.hosts_allowlist_sample)
                .build();
    }

    @Override public Session onCreateSession() {
        return new Session() {
            private RadarScreen screen;

            @Override public Screen onCreateScreen(Intent intent) {
                return screen = new RadarScreen(getCarContext());
            }

            @Override public void onCarConfigurationChanged(Configuration config) {
                if (screen != null) screen.map.draw();
            }
        };
    }

    private static final class RadarScreen extends Screen implements DefaultLifecycleObserver {
        private final Handler main = new Handler(Looper.getMainLooper());
        private final ExecutorService network = Executors.newSingleThreadExecutor();
        private final CorridorMap map;
        private boolean withMap = true;
        private int generation;
        private Forecast data;
        private String status = "Consultando previsão";

        RadarScreen(CarContext car) {
            super(car);
            map = new CorridorMap(car, () -> main.post(this::showPaneOnly));
            getLifecycle().addObserver(this);
        }

        private void showPaneOnly() {
            if (withMap) {
                withMap = false;
                map.release();
                invalidate();
            }
        }

        @Override public void onStart(LifecycleOwner owner) {
            if (withMap) {
                try {
                    getCarContext().getCarService(AppManager.class).setSurfaceCallback(map);
                } catch (RuntimeException e) {
                    showPaneOnly();
                }
            }
            update(null, "Consultando previsão");
            refresh();
        }

        @Override public void onStop(LifecycleOwner owner) {
            generation++;
            main.removeCallbacksAndMessages(null);
            data = null;
            map.show(null);
        }

        @Override public void onDestroy(LifecycleOwner owner) {
            generation++;
            network.shutdownNow();
            main.removeCallbacksAndMessages(null);
            map.release();
        }

        private void refresh() {
            int token = generation;
            network.execute(() -> {
                Forecast result = null;
                String message = "";
                try {
                    result = Forecast.fetch();
                } catch (IOException | SecurityException e) {
                    message = "Falha na conexão";
                } catch (JSONException | RuntimeException e) {
                    message = "Dados inválidos ou vencidos";
                }
                Forecast delivered = result;
                String error = message;
                main.post(() -> {
                    if (token != generation) return;
                    long now = System.currentTimeMillis();
                    if (delivered != null && !delivered.current(now)) update(null, "Previsão vencida");
                    else update(delivered, error);
                    main.postDelayed(this::refresh, data == null || data.score() == null ? 60000 : 300000);
                });
            });
        }

        private final Runnable expire = () -> update(null, "Previsão vencida");

        private void update(Forecast next, String message) {
            if (Objects.equals(data, next) && status.equals(message)) return;
            main.removeCallbacks(expire);
            data = next;
            status = message;
            if (next != null) main.postDelayed(expire, Math.max(0, next.until() - System.currentTimeMillis()));
            map.show(next);
            invalidate();
        }

        @Override public Template onGetTemplate() {
            Forecast f = data;
            if (f != null && !f.current(System.currentTimeMillis())) {
                f = null;
                map.show(null);
                status = "Previsão vencida";
            }
            boolean known = f != null && f.score() != null;
            String risk = known ? f.score() + "/100 · " + f.level() : "Sem dados";
            if (f != null && f.partial()) risk += " · Parcial";
            String place = known ? f.point() : "Sem avaliação";
            String detail = f == null ? "Atualização automática" : f.clock() + " · " + f.reason();
            int iconId = known && f.score() < 30 ? R.drawable.radar : R.drawable.hazard;
            CarIcon icon = new CarIcon.Builder(IconCompat.createWithResource(getCarContext(), iconId)).build();

            // Títulos e número de linhas fixos para não consumir a cota de navegação a cada consulta.
            Pane pane = new Pane.Builder()
                    .addRow(new Row.Builder().setTitle("Risco nas próximas 3 h")
                            .setImage(icon, Row.IMAGE_TYPE_SMALL).addText(risk)
                            .addText(f == null ? status : f.leg()).build())
                    .addRow(new Row.Builder().setTitle("Ponto de maior risco")
                            .addText(place).addText(detail).build())
                    .build();
            Header header = new Header.Builder().setStartHeaderAction(Action.APP_ICON)
                    .setTitle("Radar da Viagem").build();
            PaneTemplate info = new PaneTemplate.Builder(pane).setHeader(header).build();
            return withMap ? new MapWithContentTemplate.Builder().setContentTemplate(info).build() : info;
        }
    }
}
