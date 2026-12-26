package com.personal.healthtracker;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(RealtimeStepsPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
