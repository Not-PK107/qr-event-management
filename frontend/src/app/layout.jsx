import React from 'react';
import Script from 'next/script';
import Providers from '../components/Providers';
import '../styles/index.css';

export const metadata = {
  title: 'EventHub — Event Management & Registration',
  description: 'Reusable Event Management & Registration Platform powered by Zoho Catalyst'
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>
        <Script
          src="https://static.zohocdn.com/catalyst/sdk/js/4.6.2/catalystWebSDK.js"
          strategy="beforeInteractive"
        />
        <Script src="/__catalyst/sdk/init.js" strategy="beforeInteractive" />
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
