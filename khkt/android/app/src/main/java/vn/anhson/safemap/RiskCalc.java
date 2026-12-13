package vn.anhson.safemap;

import java.util.Locale;

/**
 * Công thức chỉ số rủi ro R — giống hệt bản web (src/main.ts → computeRisk):
 *   R = 0,40·W_mưa + 0,35·W_địa hình + 0,25·W_cộng đồng
 * Widget dùng lớp này để tự cập nhật phần mưa từ Open-Meteo khi ứng dụng chưa mở.
 */
public final class RiskCalc {
    public static final double W_RAIN = 0.40, W_TERRAIN = 0.35, W_COMMUNITY = 0.25;
    public static final double SAFE_BELOW = 4.0, DANGER_FROM = 7.0;

    private RiskCalc() {}

    public static double scoreRainTotal(double p24) {
        return Math.max(0, Math.min(10, p24 / 15.0));
    }

    public static double scoreRainIntensity(double mmh) {
        if (mmh >= 50) return 10;
        if (mmh >= 30) return 8;
        if (mmh >= 15) return 6;
        if (mmh >= 5) return 4;
        if (mmh > 0) return 2;
        return 0;
    }

    public static double scoreCommunity(int n) {
        return Math.min(10, 2 + 1.5 * Math.max(0, n));
    }

    public static double round1(double v) {
        return Math.round(v * 10.0) / 10.0;
    }

    public static double risk(double rain24, double maxIntensity, double terrainW, int communityCount) {
        double wRain = Math.max(scoreRainTotal(rain24), scoreRainIntensity(maxIntensity));
        return round1(W_RAIN * wRain + W_TERRAIN * terrainW + W_COMMUNITY * scoreCommunity(communityCount));
    }

    /** "safe" | "watch" | "danger" */
    public static String levelKey(double r) {
        if (r < SAFE_BELOW) return "safe";
        if (r < DANGER_FROM) return "watch";
        return "danger";
    }

    public static String levelLabel(String key) {
        switch (key) {
            case "danger": return "NGUY HIỂM";
            case "watch": return "CẢNH BÁO";
            default: return "AN TOÀN";
        }
    }

    public static String levelAdvice(String key) {
        switch (key) {
            case "danger": return "Nguy cơ cao — chủ động phòng tránh";
            case "watch": return "Cần theo dõi và chuẩn bị";
            default: return "Rủi ro ở mức an toàn";
        }
    }

    /** Kết quả gộp mưa 24 giờ tới. */
    public static final class Rain {
        public final double rain24, maxIntensity;
        Rain(double rain24, double maxIntensity) { this.rain24 = rain24; this.maxIntensity = maxIntensity; }
    }

    /**
     * Gộp mưa 24 giờ kể từ giờ hiện tại (giờ Việt Nam, khóa dạng "2026-12-09T17:00"),
     * cùng cách chọn mốc với normalizeWeather() trên web.
     */
    public static Rain next24h(String[] time, double[] mm, String nowKey) {
        if (time == null || time.length == 0) throw new IllegalArgumentException("Không có dữ liệu giờ");
        int idx = -1;
        for (int i = 0; i < time.length; i++) {
            String key = time[i].length() >= 13 ? time[i].substring(0, 13) + ":00" : time[i];
            if (key.compareTo(nowKey) >= 0) { idx = i; break; }
        }
        if (idx < 0) idx = Math.max(0, time.length - 25);
        if (idx > 0 && time[idx].compareTo(nowKey) > 0) idx = Math.max(0, idx - 1);
        double sum = 0, max = 0;
        for (int i = idx; i < Math.min(time.length, idx + 24); i++) {
            double v = i < mm.length && !Double.isNaN(mm[i]) ? mm[i] : 0;
            sum += v;
            if (v > max) max = v;
        }
        return new Rain(round1(sum), round1(max));
    }

    /** Khóa giờ hiện tại theo múi giờ Việt Nam (UTC+7), giống bangkokHourKey() trên web. */
    public static String vietnamHourKey(long epochMs) {
        java.util.Calendar c = java.util.Calendar.getInstance(java.util.TimeZone.getTimeZone("UTC"));
        c.setTimeInMillis(epochMs + 7L * 3600_000L);
        return String.format(Locale.ROOT, "%04d-%02d-%02dT%02d:00",
                c.get(java.util.Calendar.YEAR), c.get(java.util.Calendar.MONTH) + 1,
                c.get(java.util.Calendar.DAY_OF_MONTH), c.get(java.util.Calendar.HOUR_OF_DAY));
    }

    /** "5,4" — dấu phẩy thập phân kiểu Việt Nam. */
    public static String vn(double v) {
        return String.format(Locale.ROOT, "%.1f", v).replace('.', ',');
    }
}
