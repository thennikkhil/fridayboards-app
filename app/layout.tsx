import { brandName } from "@/lib/brand"
import "./globals.css"
import { Toaster } from "sonner"

export const metadata = {
  metadataBase: new URL(process.env.BETTER_AUTH_URL || "http://localhost:3000"),
  title: { default: brandName, template: `%s | ${brandName}` },
  applicationName: brandName,
  description: "A shared whiteboard for study groups and a personal project in development.",
}
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        {children}
        <Toaster position="top-center" duration={2500} richColors />
      </body>
    </html>
  )
}
