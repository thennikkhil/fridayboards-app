import { brandName } from "@/lib/brand"
import "./globals.css"
import { Toaster } from "sonner"
export const metadata = {
  title: { default: brandName, template: `%s | ${brandName}` },
  applicationName: brandName,
  description:
    "A shared whiteboard for study groups. Sketch solutions, annotate readings, and write notes together.",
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
