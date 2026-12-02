package app.daybook.diary;

import android.content.Context;
import android.content.SharedPreferences;
import android.os.Build;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;

import androidx.biometric.BiometricManager;

import java.security.KeyStore;

import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;

/**
 * Fingerprint unlock. The PIN is encrypted with a key that lives in the phone's secure hardware
 * (Android Keystore) and can only be used right after a strong biometric check. If a new fingerprint
 * is added to the phone, the key is destroyed by Android and Yliop asks for the PIN again.
 */
final class Bio {
    static final String ALIAS = "yliop_bio", PREFS = "yliop_bio";
    static final int STRONG = BiometricManager.Authenticators.BIOMETRIC_STRONG;

    static boolean available(Context c) { return BiometricManager.from(c).canAuthenticate(STRONG) == BiometricManager.BIOMETRIC_SUCCESS; }

    static SecretKey newKey() throws Exception {
        off(null);
        KeyGenerator kg = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        KeyGenParameterSpec.Builder b = new KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256)
            .setUserAuthenticationRequired(true)
            .setInvalidatedByBiometricEnrollment(true);
        if (Build.VERSION.SDK_INT >= 30) b.setUserAuthenticationParameters(0, KeyProperties.AUTH_BIOMETRIC_STRONG);
        kg.init(b.build());
        return kg.generateKey();
    }

    static SecretKey key() throws Exception {
        KeyStore ks = KeyStore.getInstance("AndroidKeyStore"); ks.load(null);
        return (SecretKey) ks.getKey(ALIAS, null);
    }

    static void off(Context c) {
        try { KeyStore ks = KeyStore.getInstance("AndroidKeyStore"); ks.load(null); if (ks.containsAlias(ALIAS)) ks.deleteEntry(ALIAS); } catch (Exception ignored) { }
        if (c != null) prefs(c).edit().clear().apply();
    }

    static SharedPreferences prefs(Context c) { return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE); }
    private Bio() { }
}
