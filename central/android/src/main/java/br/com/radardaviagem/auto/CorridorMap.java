package br.com.radardaviagem.auto;

import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.Rect;
import android.graphics.RectF;
import android.graphics.Typeface;
import android.view.Surface;

import androidx.car.app.CarContext;
import androidx.car.app.SurfaceCallback;
import androidx.car.app.SurfaceContainer;

import java.util.List;

/** Esquema em projeção equiretangular dos pontos consultados. Sem posição do veículo. */
final class CorridorMap implements SurfaceCallback {
    private final CarContext car;
    private final Runnable onFailure;
    private final Rect visible = new Rect(), stable = new Rect();
    private Surface surface;
    private float dp;
    private Forecast forecast;

    CorridorMap(CarContext car, Runnable onFailure) {
        this.car = car;
        this.onFailure = onFailure;
    }

    @Override public void onSurfaceAvailable(SurfaceContainer container) {
        Surface next = container.getSurface();
        if (surface != next) release();
        surface = next;
        dp = container.getDpi() > 0 ? container.getDpi() / 160f : 1f;
        draw();
    }

    @Override public void onVisibleAreaChanged(Rect area) { visible.set(area); draw(); }
    @Override public void onStableAreaChanged(Rect area) { stable.set(area); draw(); }
    @Override public void onSurfaceDestroyed(SurfaceContainer container) { release(); }

    void release() {
        if (surface != null) surface.release();
        surface = null;
        stable.setEmpty();
        visible.setEmpty();
    }

    void show(Forecast value) { forecast = value; draw(); }

    void draw() {
        Surface target = surface;
        if (target == null || !target.isValid()) return;
        try {
            Canvas canvas = target.lockCanvas(null);
            try {
                paint(canvas);
            } finally {
                target.unlockCanvasAndPost(canvas);
            }
        } catch (IllegalArgumentException | IllegalStateException | Surface.OutOfResourcesException e) {
            onFailure.run();
        }
    }

    private void paint(Canvas c) {
        boolean dark = car.isDarkMode();
        int paper = dark ? 0xff0c202c : 0xffeaf2f4;
        int ink = dark ? 0xfff1fbff : 0xff163546;
        c.drawColor(paper);
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setColor(dark ? 0xff17323d : 0xffd9e6ea);
        p.setStrokeWidth(dp);
        for (float x = 0; x < c.getWidth(); x += 48 * dp) c.drawLine(x, 0, x, c.getHeight(), p);
        for (float y = 0; y < c.getHeight(); y += 48 * dp) c.drawLine(0, y, c.getWidth(), y, p);

        RectF area = new RectF(0, 0, c.getWidth(), c.getHeight());
        if (!visible.isEmpty() && !area.intersect(new RectF(visible))) return;
        if (!stable.isEmpty()) area.intersect(new RectF(stable));
        c.clipRect(area);
        p.setTextAlign(Paint.Align.CENTER);
        p.setTypeface(Typeface.DEFAULT_BOLD);
        p.setTextSize(16 * dp);
        p.setColor(ink);
        if (forecast == null || forecast.score() == null || !forecast.current(System.currentTimeMillis())) {
            c.drawText("Sem previsão", area.centerX(), area.centerY(), p);
            return;
        }
        if (area.width() <= 64 * dp || area.height() <= 104 * dp) {
            p.setColor(color(forecast.score(), dark));
            c.drawText(forecast.score() + "/100", area.centerX(), area.centerY(), p);
            return;
        }

        List<Forecast.Site> sites = forecast.points();
        double west = 180, east = -180, south = 90, north = -90;
        for (Forecast.Site s : sites) {
            west = Math.min(west, s.lon());
            east = Math.max(east, s.lon());
            south = Math.min(south, s.lat());
            north = Math.max(north, s.lat());
        }
        double cos = Math.cos(Math.toRadians((north + south) / 2));
        double scale = Math.min(
                Math.max(0, area.width() - 64 * dp) / Math.max(.001, cos * (east - west)),
                Math.max(0, area.height() - 104 * dp) / Math.max(.001, north - south));
        float[] xs = new float[sites.size()], ys = new float[sites.size()];
        int focus = 0;
        Path line = new Path();
        for (int i = 0; i < sites.size(); i++) {
            Forecast.Site s = sites.get(i);
            xs[i] = area.centerX() + (float) ((s.lon() - (east + west) / 2) * cos * scale);
            ys[i] = area.centerY() - (float) ((s.lat() - (north + south) / 2) * scale);
            if (s.name().equals(forecast.point()) && forecast.score().equals(s.score())) focus = i;
        }
        List<Integer> path = forecast.path();
        int first = path.get(0), last = path.get(path.size() - 1);
        line.moveTo(xs[first], ys[first]);
        for (int j = 1; j < path.size(); j++) {
            int i = path.get(j);
            line.lineTo(xs[i], ys[i]);
        }
        p.setStyle(Paint.Style.STROKE);
        p.setStrokeJoin(Paint.Join.ROUND);
        p.setStrokeWidth(5 * dp);
        p.setColor(dark ? 0xff769ba7 : 0xff73909d);
        c.drawPath(line, p);
        p.setStyle(Paint.Style.FILL);
        for (int i = 0; i < sites.size(); i++) {
            p.setColor(paper);
            c.drawCircle(xs[i], ys[i], 7 * dp, p);
            p.setColor(color(sites.get(i).score(), dark));
            c.drawCircle(xs[i], ys[i], 5 * dp, p);
        }
        p.setColor(paper);
        c.drawCircle(xs[focus], ys[focus], 22 * dp, p);
        p.setColor(color(forecast.score(), dark));
        c.drawCircle(xs[focus], ys[focus], 19 * dp, p);
        p.setColor(paper);
        c.drawText(String.valueOf(forecast.score()), xs[focus], ys[focus] - (p.ascent() + p.descent()) / 2, p);

        p.setColor(ink);
        if (area.height() >= 110 * dp && area.width() >= 88 * dp) {
            int top = ys[first] <= ys[last] ? first : last, bottom = top == first ? last : first;
            if (first == last) {
                for (int i : path) {
                    if (ys[i] < ys[top]) top = i;
                    if (ys[i] > ys[bottom]) bottom = i;
                }
            }
            label(c, p, area, sites.get(top).name(), xs[top], area.top + 26 * dp);
            if (top != bottom) label(c, p, area, sites.get(bottom).name(), xs[bottom], area.bottom - 13 * dp);
        }
    }

    private void label(Canvas c, Paint p, RectF area, String name, float x, float y) {
        float pad = p.measureText(name) / 2 + 6 * dp;
        if (2 * pad <= area.width()) c.drawText(name, Math.max(area.left + pad, Math.min(area.right - pad, x)), y, p);
    }

    private static int color(Integer score, boolean dark) {
        if (score == null) return dark ? 0xffaab6c2 : 0xff657580;
        if (score >= 80) return dark ? 0xffff8097 : 0xffb31140;
        if (score >= 55) return dark ? 0xffffa466 : 0xffb14404;
        if (score >= 30) return dark ? 0xffffd75d : 0xff8b6200;
        return dark ? 0xff50dfb6 : 0xff007558;
    }
}
