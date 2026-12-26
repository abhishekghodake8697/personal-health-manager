package com.personal.healthtracker;

import android.Manifest;
import android.content.Context;
import android.content.SharedPreferences;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.os.Build;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

@CapacitorPlugin(
    name = "RealtimeSteps",
    permissions = {
        @Permission(
            alias = "activity",
            strings = { Manifest.permission.ACTIVITY_RECOGNITION }
        )
    }
)
public class RealtimeStepsPlugin extends Plugin implements SensorEventListener {

    private static final String PREFS_NAME = "pht_realtime_steps";
    private static final String KEY_DATE = "date";
    private static final String KEY_HC_BASELINE = "hc_baseline";
    private static final String KEY_SENSOR_AT_BASELINE = "sensor_at_baseline";
    private static final String KEY_LAST_RAW = "last_raw";
    private static final String KEY_LAST_LIVE = "last_live";

    private SensorManager sensorManager;
    private Sensor stepCounterSensor;
    private boolean listening = false;
    private boolean shouldListenWhenResumed = false;

    @Override
    public void load() {
        super.load();
        sensorManager = (SensorManager) getContext().getSystemService(Context.SENSOR_SERVICE);
        if (sensorManager != null) {
            stepCounterSensor = sensorManager.getDefaultSensor(Sensor.TYPE_STEP_COUNTER);
        }
    }

    @Override
    protected void handleOnResume() {
        super.handleOnResume();
        if (shouldListenWhenResumed && hasActivityPermission()) {
            registerSensorListener();
        }
    }

    @Override
    protected void handleOnPause() {
        super.handleOnPause();
        unregisterSensorListener();
    }

    @Override
    protected void handleOnDestroy() {
        super.handleOnDestroy();
        unregisterSensorListener();
    }

    @PluginMethod
    public void isSupported(PluginCall call) {
        JSObject res = new JSObject();
        res.put("supported", stepCounterSensor != null);
        res.put("permissionGranted", hasActivityPermission());
        call.resolve(res);
    }

    @PluginMethod
    public void requestPermission(PluginCall call) {
        if (stepCounterSensor == null) {
            JSObject res = new JSObject();
            res.put("supported", false);
            res.put("permissionGranted", false);
            call.resolve(res);
            return;
        }
        if (hasActivityPermission()) {
            JSObject res = new JSObject();
            res.put("supported", true);
            res.put("permissionGranted", true);
            call.resolve(res);
            return;
        }
        requestPermissionForAlias("activity", call, "activityPermissionCallback");
    }

    @PermissionCallback
    private void activityPermissionCallback(PluginCall call) {
        boolean granted = hasActivityPermission();
        JSObject res = new JSObject();
        res.put("supported", stepCounterSensor != null);
        res.put("permissionGranted", granted);
        if (granted && shouldListenWhenResumed) {
            registerSensorListener();
        }
        call.resolve(res);
    }

    @PluginMethod
    public void startListening(PluginCall call) {
        shouldListenWhenResumed = true;
        if (stepCounterSensor == null) {
            JSObject res = new JSObject();
            res.put("started", false);
            res.put("reason", "no_sensor");
            call.resolve(res);
            return;
        }
        if (!hasActivityPermission()) {
            JSObject res = new JSObject();
            res.put("started", false);
            res.put("reason", "permission_required");
            call.resolve(res);
            return;
        }
        boolean ok = registerSensorListener();
        SharedPreferences prefs = getPrefs();
        String today = getTodayKey();
        rollDayIfNeeded(prefs, today);
        long currentSteps = prefs.getLong(KEY_LAST_LIVE, 0L);

        JSObject res = new JSObject();
        res.put("started", ok);
        res.put("date", today);
        res.put("steps", currentSteps);
        call.resolve(res);
    }

    @PluginMethod
    public void stopListening(PluginCall call) {
        shouldListenWhenResumed = false;
        unregisterSensorListener();
        call.resolve();
    }

    @PluginMethod
    public void anchorHealthConnectSteps(PluginCall call) {
        String date = call.getString("date", getTodayKey());
        long hcSteps = Math.max(0L, call.getLong("steps", 0L));
        String today = getTodayKey();

        if (!today.equals(date)) {
            JSObject res = new JSObject();
            res.put("date", date);
            res.put("steps", hcSteps);
            call.resolve(res);
            return;
        }

        SharedPreferences prefs = getPrefs();
        rollDayIfNeeded(prefs, today);

        long oldHc = prefs.getLong(KEY_HC_BASELINE, 0L);
        long sensorAtBaseline = prefs.getLong(KEY_SENSOR_AT_BASELINE, -1L);
        long lastRaw = prefs.getLong(KEY_LAST_RAW, -1L);
        long lastLive = prefs.getLong(KEY_LAST_LIVE, 0L);

        SharedPreferences.Editor editor = prefs.edit();
        long resultingLive = lastLive;

        if (hcSteps >= lastLive) {
            // Health Connect caught up or surpassed sensor (e.g., watch steps)
            editor.putLong(KEY_HC_BASELINE, hcSteps);
            if (lastRaw >= 0L) {
                editor.putLong(KEY_SENSOR_AT_BASELINE, lastRaw);
            }
            resultingLive = hcSteps;
        } else if (hcSteps > oldHc) {
            // Health Connect partially caught up to live sensor; shift baseline smoothly without losing steps
            long deltaHc = hcSteps - oldHc;
            editor.putLong(KEY_HC_BASELINE, hcSteps);
            if (sensorAtBaseline >= 0L && lastRaw >= 0L) {
                long shifted = Math.min(lastRaw, sensorAtBaseline + deltaHc);
                editor.putLong(KEY_SENSOR_AT_BASELINE, shifted);
            }
            resultingLive = lastLive;
        }

        editor.putLong(KEY_LAST_LIVE, resultingLive);
        editor.apply();

        JSObject res = new JSObject();
        res.put("date", today);
        res.put("steps", resultingLive);
        call.resolve(res);
    }

    @Override
    public void onSensorChanged(SensorEvent event) {
        if (event == null || event.sensor == null || event.sensor.getType() != Sensor.TYPE_STEP_COUNTER) {
            return;
        }
        if (event.values == null || event.values.length == 0) {
            return;
        }

        long raw = Math.round(event.values[0]);
        if (raw < 0L) return;

        SharedPreferences prefs = getPrefs();
        String today = getTodayKey();
        rollDayIfNeeded(prefs, today);

        long hcBaseline = prefs.getLong(KEY_HC_BASELINE, 0L);
        long sensorAtBaseline = prefs.getLong(KEY_SENSOR_AT_BASELINE, -1L);
        long lastRaw = prefs.getLong(KEY_LAST_RAW, -1L);
        long lastLive = prefs.getLong(KEY_LAST_LIVE, 0L);

        if (lastRaw >= 0L && raw < lastRaw) {
            // Device rebooted: counter restarted from 0
            hcBaseline = lastLive;
            sensorAtBaseline = raw;
        } else if (sensorAtBaseline < 0L) {
            sensorAtBaseline = raw;
        }

        long delta = Math.max(0L, raw - sensorAtBaseline);
        long liveSteps = hcBaseline + delta;

        prefs
            .edit()
            .putString(KEY_DATE, today)
            .putLong(KEY_HC_BASELINE, hcBaseline)
            .putLong(KEY_SENSOR_AT_BASELINE, sensorAtBaseline)
            .putLong(KEY_LAST_RAW, raw)
            .putLong(KEY_LAST_LIVE, liveSteps)
            .apply();

        if (liveSteps != lastLive) {
            JSObject payload = new JSObject();
            payload.put("date", today);
            payload.put("steps", liveSteps);
            notifyListeners("realtimeSteps", payload);
        }
    }

    @Override
    public void onAccuracyChanged(Sensor sensor, int accuracy) {
        // No-op
    }

    private boolean hasActivityPermission() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
            return true;
        }
        return getPermissionState("activity") == PermissionState.GRANTED;
    }

    private boolean registerSensorListener() {
        if (listening || sensorManager == null || stepCounterSensor == null) {
            return listening;
        }
        listening = sensorManager.registerListener(
            this,
            stepCounterSensor,
            SensorManager.SENSOR_DELAY_UI
        );
        return listening;
    }

    private void unregisterSensorListener() {
        if (listening && sensorManager != null) {
            sensorManager.unregisterListener(this);
        }
        listening = false;
    }

    private SharedPreferences getPrefs() {
        return getContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
    }

    private String getTodayKey() {
        return new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
    }

    private void rollDayIfNeeded(SharedPreferences prefs, String today) {
        String storedDate = prefs.getString(KEY_DATE, "");
        if (!today.equals(storedDate)) {
            long lastRaw = prefs.getLong(KEY_LAST_RAW, -1L);
            prefs
                .edit()
                .putString(KEY_DATE, today)
                .putLong(KEY_HC_BASELINE, 0L)
                .putLong(KEY_SENSOR_AT_BASELINE, lastRaw)
                .putLong(KEY_LAST_LIVE, 0L)
                .apply();
        }
    }
}
