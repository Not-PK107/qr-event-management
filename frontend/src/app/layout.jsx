import React from 'react';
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
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
