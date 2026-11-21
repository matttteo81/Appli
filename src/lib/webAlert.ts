import { Alert, Platform } from 'react-native';
import { t } from '../i18n';

/**
 * Sur le web, `Alert.alert` de React Native ne fait RIEN (aucune fenêtre, aucun
 * bouton appelé) : toutes les confirmations de l'app (« Supprimer ? »…)
 * restaient donc sans effet dans l'aperçu navigateur.
 *
 * Ici on le remplace, sur le web uniquement, par une petite fenêtre dessinée
 * dans la page. (Les boîtes natives `window.confirm` sont bloquées dans
 * certains navigateurs intégrés : la confirmation était alors refusée sans
 * même s'afficher.) Sur iPhone/Android, rien ne change.
 */
type Btn = { text?: string; style?: string; onPress?: () => void };

if (Platform.OS === 'web' && typeof document !== 'undefined') {
  (Alert as any).alert = (title?: string, message?: string, buttons?: Btn[]) => {
    const list: Btn[] = buttons && buttons.length > 0 ? buttons : [{ text: t('common.ok') }];

    const overlay = document.createElement('div');
    overlay.style.cssText =
      'position:fixed;inset:0;z-index:99999;background:rgba(27,27,58,0.55);' +
      'display:flex;align-items:center;justify-content:center;padding:24px;' +
      'font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;';

    const box = document.createElement('div');
    box.style.cssText =
      'background:#FBF6EF;border-radius:18px;padding:20px;max-width:320px;width:100%;' +
      'box-shadow:0 12px 40px rgba(0,0,0,0.3);text-align:center;';

    if (title) {
      const h = document.createElement('div');
      h.textContent = title;
      h.style.cssText = 'font-size:17px;font-weight:700;color:#1B1B3A;';
      box.appendChild(h);
    }
    if (message) {
      const p = document.createElement('div');
      p.textContent = message;
      p.style.cssText = 'font-size:14px;color:#1B1B3A;opacity:0.75;margin-top:8px;line-height:1.4;';
      box.appendChild(p);
    }

    const close = () => overlay.remove();
    const row = document.createElement('div');
    row.style.cssText = 'display:flex;flex-direction:column;gap:8px;margin-top:16px;';
    // Les actions d'abord, « Annuler » en dernier.
    const ordered = [...list.filter((b) => b.style !== 'cancel'), ...list.filter((b) => b.style === 'cancel')];
    for (const b of ordered) {
      const btn = document.createElement('button');
      btn.textContent = b.text ?? t('common.ok');
      const bg =
        b.style === 'cancel' ? 'transparent' : b.style === 'destructive' ? '#EF8C7C' : '#F2A65A';
      btn.style.cssText =
        `border:0;border-radius:12px;padding:11px 14px;font-size:15px;font-weight:600;cursor:pointer;` +
        `background:${bg};color:#1B1B3A;`;
      btn.onclick = () => {
        close();
        b.onPress?.();
      };
      row.appendChild(btn);
    }
    box.appendChild(row);
    overlay.appendChild(box);
    document.body.appendChild(overlay);
  };
}
