// E-mails: sent with Resend when RESEND_API_KEY is set, always recorded in the "emails" table
// (visible in the admin space), so the whole process can be tested without any account.
import type { Env } from './env';
import { siteUrl } from './env.ts';
import { run, uid, now } from './db.ts';

const NB = ' ';

export const esc = (s: unknown) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

// same identity as the site: white, the ink of the logo, 1px borders, the logo on top (no gradient)
function layout(title: string, body: string, env: Env) {
  const site = siteUrl(env);
  return `<!doctype html><html lang="fr"><body style="margin:0;background:#f6f7f9;font-family:Inter,'Segoe UI',Helvetica,Arial,sans-serif;color:#2b2f45">
  <table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
  <table width="560" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border:1px solid #e2e5ea;border-radius:14px">
  <tr><td style="padding:22px 28px;border-bottom:1px solid #eceef2"><img src="${site}/brand/logo-nom.svg" alt="Opal Creation Studio" height="34" style="height:34px;width:auto;display:block" /></td></tr>
  <tr><td style="padding:28px">
  <h1 style="font-size:20px;line-height:1.3;margin:0 0 16px;color:#2b2f45">${esc(title)}</h1>
  ${body}
  </td></tr>
  <tr><td style="padding:18px 28px;border-top:1px solid #eceef2;font-size:12.5px;color:#6a6f84">Opal Creation Studio · Bruxelles · <a href="${site}" style="color:#6a6f84">${site.replace(/^https?:\/\//, '')}</a></td></tr>
  </table></td></tr></table></body></html>`;
}

const p = (t: string) => `<p style="font-size:15px;line-height:1.6;margin:0 0 14px;color:#474b62">${t}</p>`;
const button = (href: string, label: string) =>
  `<p style="margin:22px 0"><a href="${esc(href)}" style="display:inline-block;background:#2b2f45;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:10px;font-weight:600;font-size:14px">${esc(label)}</a></p>`;

export async function sendEmail(env: Env, to: string, subject: string, html: string, replyTo?: string) {
  const id = uid('m_');
  let status = 'enregistre';
  let error: string | null = null;
  if (env.RESEND_API_KEY) {
    try {
      const r = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: env.RESEND_FROM || 'Opal Creation Studio <onboarding@resend.dev>', to: [to], subject, html, ...(replyTo ? { reply_to: replyTo } : {}) }),
      });
      status = r.ok ? 'envoye' : 'erreur';
      if (!r.ok) error = (await r.text()).slice(0, 500);
    } catch (e: any) {
      status = 'erreur';
      error = String(e?.message || e).slice(0, 500);
    }
  }
  await run(env, 'INSERT INTO emails (id, to_addr, subject, html, status, error, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    id, to, subject, html, status, error, now());
  return status;
}

// ---------- templates (French reference versions, see docs/messages.md) ----------

export const mail = {
  code: (env: Env, code: string) => ({
    subject: 'Votre code de confirmation',
    html: layout('Votre code de confirmation', p('Voici votre code pour accéder à votre espace client :') +
      `<p style="font-size:32px;letter-spacing:8px;font-weight:bold;margin:8px 0 18px">${esc(code)}</p>` +
      p('Il est valable 10 minutes. Si vous n\'êtes pas à l\'origine de cette demande, ignorez simplement ce message.'), env),
  }),
  adminCode: (env: Env, code: string) => ({
    subject: 'Code de connexion à l\'espace admin',
    html: layout('Connexion à l\'espace admin', p('Votre code :') +
      `<p style="font-size:32px;letter-spacing:8px;font-weight:bold;margin:8px 0 18px">${esc(code)}</p>` + p('Valable 10 minutes.'), env),
  }),
  requestReceived: (env: Env, name: string) => ({
    subject: 'Demande reçue — votre aperçu arrive',
    html: layout(`Merci ${name || ''} !`, p('Votre demande est bien reçue. Nous préparons un aperçu gratuit d\'une page de votre futur site, à partir des informations que vous avez données.') +
      p('Vous le recevrez dans votre espace client sous 48 h. Rien à payer d\'ici là.') + button(`${siteUrl(env)}/dashboard`, 'Ouvrir mon espace'), env),
  }),
  previewReady: (env: Env, name: string) => ({
    subject: 'Votre aperçu est prêt',
    html: layout(`${name || 'Bonjour'}, votre aperçu est prêt`, p('Découvrez la première page de votre futur site dans votre espace client.') +
      p('S\'il vous plaît, vous pourrez lancer la finalisation en réglant l\'acompte de 50 %. Sinon, demandez simplement un changement.') +
      button(`${siteUrl(env)}/dashboard`, 'Voir mon aperçu'), env),
  }),
  depositReceived: (env: Env, name: string, amount: string) => ({
    subject: 'Acompte reçu — la finalisation commence',
    html: layout('Merci, l\'acompte est bien reçu', p(`Nous avons reçu votre acompte de ${esc(amount)}. La finalisation de votre site commence.`) +
      p('Pour avancer vite, déposez dans votre espace vos photos, votre logo et votre nom de domaine.') +
      button(`${siteUrl(env)}/dashboard`, 'Déposer mes contenus'), env),
  }),
  finalReady: (env: Env, name: string) => ({
    subject: 'Votre site est finalisé',
    html: layout(`${name || 'Bonjour'}, votre site est prêt`, p('Votre site complet est visible dans votre espace client. Vérifiez-le tranquillement : deux séries de corrections sont incluses.') +
      p('Quand tout vous convient, validez-le et réglez le solde : il sera mis en ligne à votre nom.') +
      button(`${siteUrl(env)}/dashboard`, 'Voir mon site'), env),
  }),
  balanceReceived: (env: Env, amount: string) => ({
    subject: 'Solde reçu — mise en ligne en cours',
    html: layout('Merci, le solde est bien reçu', p(`Nous avons reçu votre paiement de ${esc(amount)}. Votre site est en cours de mise en ligne : vous recevrez un message dès qu\'il est visible.`), env),
  }),
  delivered: (env: Env, url: string, tutorial?: string) => ({
    subject: 'Votre site est en ligne',
    html: layout('Votre site est en ligne !', p(`Il est visible ici : <a href="${esc(url)}">${esc(url)}</a>`) +
      p('Dans votre espace client, vous trouverez vos accès et votre guide : comment demander une modification et garder votre nom de domaine actif (il se renouvelle chaque année, à votre nom).') +
      (tutorial ? p(`Le tutoriel (quelques minutes) vous montre tout pas à pas : <a href="${esc(tutorial)}">le regarder</a>.`) : '') +
      p('Votre abonnement Tranquillité démarre aujourd\'hui : réglez sa première période depuis votre espace. Il garde votre site en ligne, et vous y modifiez vous-même ce que comprend votre formule (horaires, annonce…). Pour le reste, envoyez-nous une demande : nous la traitons sous 48 h ouvrables.') +
      button(`${siteUrl(env)}/dashboard`, 'Ouvrir mon espace et mon guide'), env),
  }),
  paymentReminder: (env: Env, name: string, what: string, amount: string) => ({
    subject: `Petit rappel : ${what}`,
    html: layout(`Bonjour ${name || ''}`, p(`Nous nous permettons de vous rappeler que le paiement « ${esc(what)} » de ${esc(amount)} est en attente.`) +
      p('Vous pouvez le régler en quelques secondes depuis votre espace client, par carte ou Bancontact.') +
      button(`${siteUrl(env)}/dashboard`, 'Régler maintenant'), env),
  }),
  /** a visitor wrote through the contact form of the client's own website */
  siteMessage: (env: Env, f: { name: string; email: string; phone: string; message: string; page: string }) => ({
    subject: `Nouveau message de ${f.name} sur votre site`,
    html: layout('Un visiteur vous a écrit', p(`<b>${esc(f.name)}</b> · <a href="mailto:${esc(f.email)}">${esc(f.email)}</a>${f.phone ? ` · ${esc(f.phone)}` : ''}`) +
      `<div style="font-size:15px;line-height:1.6;margin:0 0 14px;padding:14px 16px;background:#f4f2f9;border-radius:10px;white-space:pre-wrap">${esc(f.message)}</div>` +
      p('Répondez simplement à cet e-mail : votre réponse part directement au visiteur.') +
      `<p style="font-size:12px;color:#6b6680;margin:0">Envoyé depuis ${esc(f.page)}. Le formulaire de votre site est géré par Opal Creation Studio.</p>`, env),
  }),
  contactAck: (env: Env, name: string) => ({
    subject: 'Nous avons bien reçu votre message',
    html: layout(`Merci ${name || ''} !`, p('Votre message est bien arrivé. Nous vous répondons par écrit sous 48 h ouvrées.') +
      p('Envie de voir votre futur site tout de suite ? Configurez-le en 5 minutes : l\'aperçu est offert.') +
      button(`${siteUrl(env)}/commander`, 'Recevoir mon aperçu gratuit'), env),
  }),
  /** a client edit (validated, or published at once) is now on the site */
  contentLive: (env: Env, url?: string) => ({
    subject: 'Votre modification est en ligne',
    html: layout('Votre modification est en ligne', p('Elle est visible sur votre site dès maintenant, dans toutes vos langues.') + (url ? button(url, 'Voir mon site') : button(`${siteUrl(env)}/dashboard/contenu`, 'Voir mon contenu')), env),
  }),
  /** a client edit the studio did not publish, with the reason */
  contentRefused: (env: Env, reason: string) => ({
    subject: 'Votre modification n\'a pas été publiée',
    html: layout('Votre modification n\'a pas été publiée', p('Nous avons relu votre modification et ne l\'avons pas mise en ligne, pour cette raison :') +
      `<div style="font-size:15px;line-height:1.6;margin:0 0 14px;padding:14px 16px;background:#f4f2f9;border-radius:10px;white-space:pre-wrap">${esc(reason)}</div>` +
      p('Vous pouvez la corriger et la renvoyer depuis votre espace.') + button(`${siteUrl(env)}/dashboard/contenu`, 'Modifier mon contenu'), env),
  }),
  /** a request the studio marked « hors formule »: the plan that covers it, or a quote (above Diamant) */
  requestOutOfScope: (env: Env, title: string, planName: string | null) => ({
    subject: 'Votre demande sort de votre formule',
    html: layout('Votre demande sort de votre formule', planName
      ? p(`« ${esc(title)} » relève de la formule ${esc(planName)}. En changeant de formule, vous l'obtenez avec tout ce qu'elle comprend.`) +
        button(`${siteUrl(env)}/dashboard/factures#formule`, 'Changer de formule')
      : p(`« ${esc(title)} » se fait sur devis${NB}: nous revenons vers vous avec un prix.`), env),
  }),
  requestDone: (env: Env, title: string, url?: string) => ({
    subject: `C'est fait : ${title}`,
    html: layout('Votre demande est traitée', p(`« ${esc(title)} » est terminé.`) + (url ? button(url, 'Voir le résultat') : ''), env),
  }),
  urgentAck: (env: Env) => ({
    subject: 'Votre message est transmis en priorité',
    html: layout('Message transmis en priorité', p('Votre message est transmis en priorité à l\'équipe. Vous recevez une réponse très rapidement.'), env),
  }),
  /** Tranquillité cancelled (planned at period end, or immediate): one paragraph per line */
  subscriptionCancel: (env: Env, lines: string[]) => ({
    subject: 'Tranquillité : résiliation enregistrée',
    html: layout('Résiliation de Tranquillité', lines.map((l) => p(esc(l))).join('') +
      button(`${siteUrl(env)}/dashboard/factures`, 'Voir mon abonnement'), env),
  }),
  reply: (env: Env, text: string) => ({
    subject: 'Réponse d\'Opal Creation Studio',
    html: layout('Notre réponse', esc(text).split(/\n+/).map((l) => p(l)).join(''), env),
  }),
};
