package vn.anhson.safemap;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.util.Log;
import android.view.View;
import android.widget.RemoteViews;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.TimeZone;

/**
 * Widget màn hình chính: chỉ số rủi ro R, mức cảnh báo, mưa 24 giờ tới, điểm nguy hiểm nổi bật
 * và các nút nhanh (Gửi báo cáo, Bản đồ, Gọi 112, Làm mới).
 *
 * Mỗi 30 phút (hoặc khi bấm làm mới) widget tự tải dự báo mưa Open-Meteo và tính lại R theo đúng
 * công thức trên web, dùng trọng số địa hình và số báo cáo cộng đồng từ lần mở ứng dụng gần nhất.
 */
public class RiskWidgetProvider extends AppWidgetProvider {
    private static final String TAG = "SafeMapWidget";
    public static final String ACTION_REFRESH = "vn.anhson.safemap.WIDGET_REFRESH";
    static final String WEATHER_URL = "https://api.open-meteo.com/v1/forecast?latitude=18.9325&longitude=105.0764"
            + "&hourly=precipitation,precipitation_probability&forecast_days=2&past_days=1&timezone=Asia%2FBangkok";
    private static final long STALE_MS = 25 * 60 * 1000L;

    @Override
    public void onUpdate(Context context, AppWidgetManager mgr, int[] ids) {
        refreshAsync(context, false);
    }

    @Override
    public void onAppWidgetOptionsChanged(Context context, AppWidgetManager mgr, int id, Bundle newOptions) {
        mgr.updateAppWidget(id, build(context, WidgetStore.load(context), newOptions, false));
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        if (ACTION_REFRESH.equals(intent.getAction())) {
            refreshAll(context, true);
            refreshAsync(context, true);
            return;
        }
        super.onReceive(context, intent);
    }

    /** Lấy dự báo ở luồng nền (goAsync cho phép tối đa ~10 giây). */
    private void refreshAsync(Context context, boolean force) {
        final Context app = context.getApplicationContext();
        WidgetStore.Snapshot s = WidgetStore.load(app);
        boolean stale = System.currentTimeMillis() - Math.max(s.weatherAt, s.appSyncedAt) > STALE_MS;
        if (!force && !stale) {
            refreshAll(app, false);
            return;
        }
        final PendingResult pending = goAsync();
        new Thread(() -> {
            try {
                fetchWeather(app);
            } catch (Exception e) {
                Log.w(TAG, "Không tải được dự báo: " + e.getMessage());
            } finally {
                refreshAll(app, false);
                pending.finish();
            }
        }, "safemap-widget").start();
    }

    static void fetchWeather(Context c) throws Exception {
        HttpURLConnection con = (HttpURLConnection) new URL(WEATHER_URL).openConnection();
        con.setConnectTimeout(6000);
        con.setReadTimeout(6000);
        con.setRequestProperty("Accept", "application/json");
        try {
            if (con.getResponseCode() != 200) throw new IllegalStateException("HTTP " + con.getResponseCode());
            StringBuilder sb = new StringBuilder();
            try (BufferedReader r = new BufferedReader(new InputStreamReader(con.getInputStream(), StandardCharsets.UTF_8))) {
                String line;
                while ((line = r.readLine()) != null) sb.append(line);
            }
            JSONObject hourly = new JSONObject(sb.toString()).getJSONObject("hourly");
            JSONArray t = hourly.getJSONArray("time");
            JSONArray p = hourly.getJSONArray("precipitation");
            String[] time = new String[t.length()];
            double[] mm = new double[t.length()];
            for (int i = 0; i < t.length(); i++) {
                time[i] = t.getString(i);
                mm[i] = i < p.length() ? p.optDouble(i, 0) : 0;
            }
            RiskCalc.Rain rain = RiskCalc.next24h(time, mm, RiskCalc.vietnamHourKey(System.currentTimeMillis()));
            WidgetStore.saveWeather(c, rain.rain24, rain.maxIntensity);
        } finally {
            con.disconnect();
        }
    }

    /** Vẽ lại mọi widget đang đặt trên màn hình chính. */
    public static void refreshAll(Context context, boolean loading) {
        AppWidgetManager mgr = AppWidgetManager.getInstance(context);
        int[] ids = mgr.getAppWidgetIds(new ComponentName(context, RiskWidgetProvider.class));
        if (ids == null || ids.length == 0) return;
        WidgetStore.Snapshot s = WidgetStore.load(context);
        for (int id : ids) mgr.updateAppWidget(id, build(context, s, mgr.getAppWidgetOptions(id), loading));
    }

    static RemoteViews build(Context c, WidgetStore.Snapshot s, Bundle options, boolean loading) {
        int minH = options != null ? options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 0) : 0;
        int minW = options != null ? options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0) : 0;
        boolean small = (minH > 0 && minH < 100) || (minW > 0 && minW < 200);
        RemoteViews v = new RemoteViews(c.getPackageName(), small ? R.layout.widget_risk_small : R.layout.widget_risk);

        String key = s.hasData() ? s.level : "none";
        v.setInt(R.id.widget_root, "setBackgroundResource", backgroundFor(key));
        v.setTextViewText(R.id.w_r, s.hasData() ? RiskCalc.vn(s.r) : "–");
        v.setTextViewText(R.id.w_level, s.hasData() ? (s.label.isEmpty() ? RiskCalc.levelLabel(key) : s.label) : "CHƯA CÓ DỮ LIỆU");
        v.setTextViewText(R.id.w_rain, s.hasData() ? "Mưa 24h: " + RiskCalc.vn(s.rain24) + " mm" : "Mở ứng dụng hoặc bấm ⟳");
        String updated = loading ? "Đang cập nhật…" : (s.updatedAt > 0 ? "Cập nhật " + hhmm(s.updatedAt) : "");
        v.setTextViewText(R.id.w_updated, updated);

        v.setOnClickPendingIntent(R.id.widget_root, SafeMapNativePlugin.openApp(c, "overview", 10));
        v.setOnClickPendingIntent(R.id.w_refresh, refreshIntent(c));

        if (!small) {
            String hazard = s.topHazard != null && !s.topHazard.isEmpty() ? "⚠ " + s.topHazard
                    : (s.hasData() ? (s.advice.isEmpty() ? RiskCalc.levelAdvice(key) : s.advice) : "Chỉ số rủi ro xã Anh Sơn");
            v.setTextViewText(R.id.w_hazard, hazard);
            String meta = s.hasData()
                    ? "Mưa giờ lớn nhất " + RiskCalc.vn(s.maxIntensity) + " mm/h · " + s.community + " báo cáo"
                    : "";
            v.setTextViewText(R.id.w_meta, meta);
            v.setViewVisibility(R.id.w_meta, meta.isEmpty() ? View.GONE : View.VISIBLE);
            v.setOnClickPendingIntent(R.id.w_btn_report, SafeMapNativePlugin.openApp(c, "report", 11));
            v.setOnClickPendingIntent(R.id.w_btn_map, SafeMapNativePlugin.openApp(c, "map", 12));
            Intent dial = new Intent(Intent.ACTION_DIAL, Uri.parse("tel:112")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            v.setOnClickPendingIntent(R.id.w_btn_call, PendingIntent.getActivity(c, 13, dial,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        }
        return v;
    }

    private static PendingIntent refreshIntent(Context c) {
        Intent i = new Intent(c, RiskWidgetProvider.class).setAction(ACTION_REFRESH);
        return PendingIntent.getBroadcast(c, 20, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static int backgroundFor(String key) {
        switch (key) {
            case "danger": return R.drawable.widget_bg_danger;
            case "watch": return R.drawable.widget_bg_watch;
            case "safe": return R.drawable.widget_bg_safe;
            default: return R.drawable.widget_bg_none;
        }
    }

    private static String hhmm(long ms) {
        SimpleDateFormat f = new SimpleDateFormat("HH:mm dd/MM", Locale.ROOT);
        f.setTimeZone(TimeZone.getTimeZone("Asia/Ho_Chi_Minh"));
        return f.format(new Date(ms));
    }
}
