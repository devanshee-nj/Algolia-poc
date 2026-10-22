import './globals.css';

export const metadata = {
  title: 'Engagement Rings | Algolia PLP POC',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
