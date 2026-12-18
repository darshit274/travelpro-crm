import { afterEach, expect, test, vi } from "vitest";

const sendMailMock = vi.fn();
const createTransportMock = vi.fn(() => ({ sendMail: sendMailMock }));
vi.mock("nodemailer", () => ({ default: { createTransport: createTransportMock } }));

afterEach(() => {
  vi.clearAllMocks();
  delete process.env.SMTP_HOST;
  delete process.env.SMTP_PORT;
  delete process.env.SMTP_USER;
  delete process.env.SMTP_PASS;
  delete process.env.SMTP_FROM;
});

test("sendEmail builds a transport from SMTP_* env vars and sends", async () => {
  process.env.SMTP_HOST = "smtp.example.com";
  process.env.SMTP_PORT = "587";
  process.env.SMTP_USER = "user";
  process.env.SMTP_PASS = "pass";
  process.env.SMTP_FROM = "noreply@travelpro.demo";

  const { sendEmail } = await import("@/lib/email/send");
  await sendEmail({ to: "a@example.com", subject: "Hi", html: "<p>Hi</p>" });

  expect(sendMailMock).toHaveBeenCalledWith(
    expect.objectContaining({
      to: "a@example.com",
      from: "noreply@travelpro.demo",
      subject: "Hi",
      html: "<p>Hi</p>",
    })
  );
});
