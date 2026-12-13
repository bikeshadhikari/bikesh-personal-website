import type { Metadata } from 'next';
import '@/styles/automation.css';

/** The comment automation dashboard: its own address, sign-in and look. */
export const metadata: Metadata = {
  title: { default: 'Comment Automation', template: '%s · Comment Automation' },
  robots: { index: false, follow: false },
};

export default function AutomationLayout({ children }: { children: React.ReactNode }) {
  return <div className="ad">{children}</div>;
}
