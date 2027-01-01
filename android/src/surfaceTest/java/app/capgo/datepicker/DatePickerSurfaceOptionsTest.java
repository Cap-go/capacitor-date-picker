package app.capgo.datepicker;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotEquals;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertTrue;

import java.lang.ref.WeakReference;
import java.lang.reflect.Field;
import java.lang.reflect.Modifier;
import java.util.HashMap;
import java.util.Map;
import org.junit.Test;

public class DatePickerSurfaceOptionsTest {

    @Test
    public void copyWithSurfaceOptionsParsesInlineOptions() {
        Map<String, String> surfaceOptions = new HashMap<>();
        surfaceOptions.put("mode", "date");
        surfaceOptions.put("theme", "dark");
        surfaceOptions.put("format", "yyyy-MM-dd");
        surfaceOptions.put("date", "2026-05-27");
        surfaceOptions.put("min", "2026-01-01");
        surfaceOptions.put("max", "2026-12-31");
        surfaceOptions.put("is24h", "true");
        surfaceOptions.put("minuteStep", "15");
        surfaceOptions.put("bgColor", "#1c1c1e");

        DatePickerOptions resolved = new DatePickerOptions().copyWithSurfaceOptions(surfaceOptions);

        assertEquals("date", resolved.mode);
        assertEquals("dark", resolved.theme);
        assertEquals("yyyy-MM-dd", resolved.format);
        assertEquals("2026-05-27", DateParser.format(resolved.date, resolved));
        assertNotNull(resolved.min);
        assertNotNull(resolved.max);
        assertTrue(resolved.is24h);
        assertEquals(15, resolved.minuteStep);
        assertEquals("#1c1c1e", resolved.bgColor);
    }

    @Test
    public void providerAndProducerIdentifiersMatchContract() {
        DatePickerViewProvider provider = new DatePickerViewProvider(DatePickerOptions::new, null);

        assertEquals("date-picker-view", provider.getViewType());
        assertEquals("date-picker", DatePickerSurfaceProducer.PRODUCER_TYPE);
    }

    @Test
    public void registeredProviderDoesNotRetainThePlugin() throws IllegalAccessException {
        DatePickerViewProvider provider = DatePickerSurfaceRegistration.createViewProvider(
            new DatePickerOptions(),
            new WeakReference<>(null)
        );

        int inspectedCallbacks = 0;
        for (Field holder : DatePickerViewProvider.class.getDeclaredFields()) {
            if (Modifier.isStatic(holder.getModifiers())) {
                continue;
            }
            holder.setAccessible(true);
            Object value = holder.get(provider);
            // The options supplier and the date listener are the callbacks the factory creates.
            if (
                !(value instanceof DatePickerViewProvider.BaseOptionsSupplier) &&
                !(value instanceof DatePickerViewProvider.OnDateChangeListener)
            ) {
                continue;
            }
            inspectedCallbacks++;
            for (Field captured : value.getClass().getDeclaredFields()) {
                assertNotEquals(DatePickerPlugin.class, captured.getType());
            }
        }
        assertEquals(2, inspectedCallbacks);
    }

    @Test
    public void detachDropsTheListener() {
        DatePickerViewProvider provider = new DatePickerViewProvider(DatePickerOptions::new, (surfaceId, value, timestamp) -> {});
        assertFalse(provider.isDetached());

        provider.detach();

        assertTrue(provider.isDetached());
    }
}
