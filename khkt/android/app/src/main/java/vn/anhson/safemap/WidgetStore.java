package vn.anhson.safemap;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONObject;

/** Dữ liệu widget lưu trong SharedPreferences (chỉ trên máy, không chứa thông tin cá nhân). */
public final class WidgetStore {
    private static final String PREFS = "safemap_widget";

    public static final class Snapshot {
        public double r = -1, rain24, maxIntensity, terrainW = 7;
        public int community, pending;
        public String level = "safe", label = "", advice = "", topHazard = "", source = "none";
        public boolean simulated;
        public long updatedAt, appSyncedAt, weatherAt;

        public boolean hasData() { return r >= 0; }
    }

    private WidgetStore() {}

    private static SharedPreferences prefs(Context c) {
        return c.getApplicationContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    public static Snapshot load(Context c) {
        SharedPreferences p = prefs(c);
        Snapshot s = new Snapshot();
        s.r = p.getFloat("r", -1f);
        s.rain24 = p.getFloat("rain24", 0f);
        s.maxIntensity = p.getFloat("maxI", 0f);
        s.terrainW = p.getFloat("terrainW", 7f);
        s.community = p.getInt("community", 0);
        s.pending = p.getInt("pending", 0);
        s.level = p.getString("level", "safe");
        s.label = p.getString("label", "");
        s.advice = p.getString("advice", "");
        s.topHazard = p.getString("topHazard", "");
        s.source = p.getString("source", "none");
        s.simulated = p.getBoolean("simulated", false);
        s.updatedAt = p.getLong("updatedAt", 0);
        s.appSyncedAt = p.getLong("appSyncedAt", 0);
        s.weatherAt = p.getLong("weatherAt", 0);
        return s;
    }

    /** Trạng thái do ứng dụng tính (đầy đủ nhất: có báo cáo cộng đồng & địa hình theo hồ sơ). */
    public static void saveFromApp(Context c, JSONObject d) {
        long now = System.currentTimeMillis();
        prefs(c).edit()
                .putFloat("r", (float) d.optDouble("R", 0))
                .putFloat("rain24", (float) d.optDouble("rain24", 0))
                .putFloat("maxI", (float) d.optDouble("maxIntensity", 0))
                .putFloat("terrainW", (float) d.optDouble("wTerrain", 7))
                .putInt("community", d.optInt("communityCount", 0))
                .putInt("pending", d.optInt("pendingCount", 0))
                .putString("level", d.optString("level", "safe"))
                .putString("label", d.optString("label", ""))
                .putString("advice", d.optString("advice", ""))
                .putString("topHazard", d.optString("topHazard", ""))
                .putString("source", d.optString("weatherSource", "none"))
                .putBoolean("simulated", d.optBoolean("simulated", false))
                .putLong("updatedAt", d.optLong("updatedAt", now))
                .putLong("appSyncedAt", now)
                .putLong("weatherAt", "open-meteo".equals(d.optString("weatherSource")) ? now : 0)
                .apply();
    }

    /** Widget tự lấy dự báo mưa mới: tính lại R với địa hình & số báo cáo đã biết từ lần mở app gần nhất. */
    public static Snapshot saveWeather(Context c, double rain24, double maxIntensity) {
        Snapshot s = load(c);
        double r = RiskCalc.risk(rain24, maxIntensity, s.terrainW, s.community);
        String key = RiskCalc.levelKey(r);
        long now = System.currentTimeMillis();
        prefs(c).edit()
                .putFloat("r", (float) r)
                .putFloat("rain24", (float) rain24)
                .putFloat("maxI", (float) maxIntensity)
                .putString("level", key)
                .putString("label", RiskCalc.levelLabel(key))
                .putString("advice", RiskCalc.levelAdvice(key))
                .putString("source", "open-meteo")
                .putBoolean("simulated", false)
                .putLong("updatedAt", now)
                .putLong("weatherAt", now)
                .apply();
        return load(c);
    }
}
