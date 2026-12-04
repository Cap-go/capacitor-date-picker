package app.capgo.datepicker;

import static org.junit.Assert.assertEquals;

import org.junit.Test;

public class DatePickerThemeTest {

    @Test
    public void defaultsToLightDeviceDefaultTheme() {
        assertEquals(DatePickerTheme.LIGHT, DatePickerTheme.builtIn(null, true));
        assertEquals(DatePickerTheme.LIGHT, DatePickerTheme.builtIn("light", true));
    }

    @Test
    public void darkIsAlwaysDark() {
        assertEquals(DatePickerTheme.DARK, DatePickerTheme.builtIn("dark", false));
    }

    @Test
    public void autoFollowsSystemNightMode() {
        assertEquals(DatePickerTheme.DARK, DatePickerTheme.builtIn("auto", true));
        assertEquals(DatePickerTheme.LIGHT, DatePickerTheme.builtIn("auto", false));
    }

    @Test
    public void customThemeNamesAreNotBuiltIn() {
        assertEquals(0, DatePickerTheme.builtIn("MyCustomPickerTheme", false));
    }

    @Test
    public void usesDeviceDefaultDialogThemes() {
        assertEquals(android.R.style.Theme_DeviceDefault_Light_Dialog_Alert, DatePickerTheme.LIGHT);
        assertEquals(android.R.style.Theme_DeviceDefault_Dialog_Alert, DatePickerTheme.DARK);
    }
}
