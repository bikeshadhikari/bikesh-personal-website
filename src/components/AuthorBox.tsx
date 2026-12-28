import Link from 'next/link';
import { setting, type SettingsMap } from '@/lib/settings';
import { PROFILE_ROLE, allProfiles } from '@/lib/seo';

/**
 * "Written by" under every article: who Bikesh is, in one line, with his
 * profiles. Readers see the expert behind the article, and search engines and
 * AI assistants tie the article to the same person as the rest of the site.
 */
export default function AuthorBox({ s, variant }: { s: SettingsMap; variant: 'site' | 'tech' }) {
  const name = setting(s, 'full_name', 'Bikesh Adhikari');
  const photo = setting(s, 'photo');
  const profiles = allProfiles(s);
  const label = (u: string) => {
    const host = u.replace(/^https?:\/\/(www\.)?/, '').split('/')[0];
    return ({ 'instagram.com': 'Instagram', 'facebook.com': 'Facebook', 'youtube.com': 'YouTube', 'tiktok.com': 'TikTok', 'linkedin.com': 'LinkedIn', 'github.com': 'GitHub', 'x.com': 'X', 'twitter.com': 'X' } as Record<string, string>)[host] ?? host;
  };
  return (
    <aside className={`author-box author-box-${variant}`} aria-label={`About the author, ${name}`}>
      {photo && (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="author-box-photo" src={photo} alt={name} width={72} height={72} loading="lazy" />
      )}
      <div>
        <p className="author-box-kicker">Written by</p>
        <p className="author-box-name">
          <Link href="/about" rel="author">{name}</Link> <span>(@bikesh.adh)</span>
        </p>
        <p className="author-box-role">
          {name} is a {PROFILE_ROLE}. He explains technology and AI in simple Nepali as Simplified Tech by Bikesh,
          and every guide here is one he has tested himself.
        </p>
        <p className="author-box-links">
          <Link href="/tech/about">About Bikesh</Link>
          {profiles.map((u) => <a key={u} href={u} target="_blank" rel="me noopener noreferrer">{label(u)}</a>)}
        </p>
      </div>
    </aside>
  );
}
