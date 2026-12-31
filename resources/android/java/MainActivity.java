package com.hskeane.app;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(PaperThemePlugin.class);
        super.onCreate(savedInstanceState);
        PaperThemePlugin.paint(this, getBridge(), PaperThemePlugin.isDark(this));
    }
}
