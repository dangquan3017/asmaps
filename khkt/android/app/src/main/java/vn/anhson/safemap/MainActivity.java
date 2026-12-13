package vn.anhson.safemap;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Plugin gốc của ứng dụng (widget, thông báo, mở đúng trang từ widget) phải đăng ký trước super.onCreate.
        registerPlugin(SafeMapNativePlugin.class);
        super.onCreate(savedInstanceState);
    }
}
