package fr.siloto.app;

import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;

import java.nio.ByteBuffer;
import java.security.GeneralSecurityException;
import java.security.KeyStore;

import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/**
 * Chiffre la clé des données avec une clé d'Android Keystore. Celle-ci ne sort jamais du système sécurisé du téléphone, et Android l'efface
 * avec l'application. Elle sert sans empreinte ni code : c'est le verrouillage du téléphone qui protège.
 */
final class Coffre {
    private static final String NOM = "siloto", MAGASIN = "AndroidKeyStore", MODE = "AES/GCM/NoPadding";
    private static final int IV = 12;

    private Coffre() {}

    private static KeyStore magasin() throws GeneralSecurityException {
        KeyStore k = KeyStore.getInstance(MAGASIN);
        try { k.load(null); } catch (java.io.IOException e) { throw new GeneralSecurityException(e); }
        return k;
    }

    /** Une clé neuve à chaque fois : ce qui a été scellé avant devient illisible. */
    static String sceller(String clair) throws GeneralSecurityException {
        oublier();
        KeyGenerator g = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, MAGASIN);
        g.init(new KeyGenParameterSpec.Builder(NOM, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .build());
        Cipher c = Cipher.getInstance(MODE);
        c.init(Cipher.ENCRYPT_MODE, g.generateKey());
        byte[] s = c.doFinal(Base64.decode(clair, Base64.NO_WRAP));
        return Base64.encodeToString(ByteBuffer.allocate(IV + s.length).put(c.getIV()).put(s).array(), Base64.NO_WRAP);
    }

    static String ouvrir(String scelle) throws GeneralSecurityException {
        byte[] o = Base64.decode(scelle, Base64.NO_WRAP);
        SecretKey k = (SecretKey) magasin().getKey(NOM, null);
        if (k == null || o.length <= IV) throw new GeneralSecurityException("Aucune clé.");
        Cipher c = Cipher.getInstance(MODE);
        c.init(Cipher.DECRYPT_MODE, k, new GCMParameterSpec(128, o, 0, IV));
        return Base64.encodeToString(c.doFinal(o, IV, o.length - IV), Base64.NO_WRAP);
    }

    static void oublier() throws GeneralSecurityException {
        magasin().deleteEntry(NOM);
    }
}
