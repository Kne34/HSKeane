package com.hskeane.app;

import android.app.Activity;
import android.content.Context;
import android.graphics.drawable.ColorDrawable;
import android.os.Build;
import android.view.Window;
import androidx.core.content.ContextCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.Bridge;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "PaperTheme")
public class PaperThemePlugin extends Plugin {

    private static final String STORE = "hskeane";
    private static final String DARK = "dark";

    @PluginMethod
    public void setDark(PluginCall call) {
        final boolean dark = Boolean.TRUE.equals(call.getBoolean("dark", false));
        final Activity activity = getActivity();
        activity.getSharedPreferences(STORE, Context.MODE_PRIVATE).edit().putBoolean(DARK, dark).apply();
        activity.runOnUiThread(() -> {
            paint(activity, getBridge(), dark);
            call.resolve();
        });
    }

    static boolean isDark(Context context) {
        return context.getSharedPreferences(STORE, Context.MODE_PRIVATE).getBoolean(DARK, false);
    }

    static void paint(Activity activity, Bridge bridge, boolean dark) {
        final int color = ContextCompat.getColor(activity, dark ? R.color.hskeane_paper_dark : R.color.hskeane_paper);
        final Window window = activity.getWindow();
        window.setBackgroundDrawable(new ColorDrawable(color));
        window.setStatusBarColor(color);
        if (bridge != null && bridge.getWebView() != null) {
            bridge.getWebView().setBackgroundColor(color);
        }

        final WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(window, window.getDecorView());
        controller.setAppearanceLightStatusBars(!dark);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            window.setNavigationBarColor(color);
            controller.setAppearanceLightNavigationBars(!dark);
        }
    }
}
