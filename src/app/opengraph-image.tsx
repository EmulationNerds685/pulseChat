import { ImageResponse } from "next/og";

export const size = {
  width: 1200,
  height: 630,
};

export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "72px",
          backgroundColor: "#09090b",
          color: "#f4f4f5",
          fontFamily: "sans-serif",
          backgroundImage:
            "radial-gradient(circle at 50% 0%, rgba(79, 70, 229, 0.28), transparent 60%)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "20px" }}>
          <div
            style={{
              width: "64px",
              height: "64px",
              borderRadius: "16px",
              backgroundColor: "#4f46e5",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: "34px",
              fontWeight: 700,
              color: "#ffffff",
            }}
          >
            #
          </div>
          <span
            style={{
              fontSize: "40px",
              fontWeight: 700,
              letterSpacing: "-0.02em",
            }}
          >
            PulseChat
          </span>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
          <div
            style={{
              fontSize: "58px",
              fontWeight: 700,
              lineHeight: 1.1,
              letterSpacing: "-0.03em",
              maxWidth: "920px",
            }}
          >
            Real-time multi-room chat with persistent history.
          </div>
          <div
            style={{
              fontSize: "26px",
              color: "#94949e",
              maxWidth: "820px",
            }}
          >
            Public and private rooms, live presence, and GitHub or Google
            sign-in.
          </div>
        </div>

        <div
          style={{
            display: "flex",
            gap: "14px",
            fontSize: "20px",
            color: "#c4c4cc",
          }}
        >
          <span
            style={{
              padding: "10px 18px",
              borderRadius: "9999px",
              backgroundColor: "#18181b",
              border: "1px solid #27272a",
            }}
          >
            Real-time rooms
          </span>
          <span
            style={{
              padding: "10px 18px",
              borderRadius: "9999px",
              backgroundColor: "#18181b",
              border: "1px solid #27272a",
            }}
          >
            Private channels
          </span>
          <span
            style={{
              padding: "10px 18px",
              borderRadius: "9999px",
              backgroundColor: "#18181b",
              border: "1px solid #27272a",
            }}
          >
            Persistent history
          </span>
        </div>
      </div>
    ),
    {
      ...size,
    }
  );
}
