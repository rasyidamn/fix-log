import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  // Izinkan dev server dibuka dari PC lain lewat IP LAN mana pun (tetap jalan walau IP DHCP berubah).
  // `*` = tepat satu bagian IP, mis. 192.168.*.* cocok dengan 192.168.50.130.
  allowedDevOrigins: ["192.168.*.*", "10.*.*.*"],
  cacheComponents: true,
  partialPrefetching: true,
  // Indikator dev Next.js dipindah agar tidak menutupi info AI di footer sidebar.
  devIndicators: { position: "bottom-right" },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
