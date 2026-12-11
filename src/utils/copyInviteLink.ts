// "Copy invite link": asks the API for a fresh set-password link, copies it
// and shows it, so a lost invitation email can be handed over by hand.
import Swal from './swal';

type T = (key: string, ns?: string) => string;

export async function copyInviteLink(fetchLink: () => Promise<{ url: string }>, t: T) {
  try {
    const { url } = await fetchLink();
    let copied = false;
    try {
      await navigator.clipboard.writeText(url);
      copied = true;
    } catch {
      copied = false;
    }
    await Swal.fire({
      title: copied ? t('inviteLinkCopied', 'users') : t('inviteLinkTitle', 'users'),
      html: `<p style="margin-bottom:8px">${t('inviteLinkNote', 'users')}</p><input dir="ltr" readonly value="${url.replace(/"/g, '&quot;')}" style="width:100%;padding:8px;border:1px solid #ddd;border-radius:8px;font-size:12px" onfocus="this.select()" />`,
      icon: 'success',
    });
  } catch (err) {
    Swal.fire(t('inviteLinkError', 'users'), (err as { message?: string })?.message || '', 'error');
  }
}
