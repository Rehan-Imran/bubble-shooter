import "./globals.css";

export const metadata = {
  title: "Bubble Pop Carnival",
  description: "A colorful, kid-friendly bubble shooter game built with Next.js."
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
