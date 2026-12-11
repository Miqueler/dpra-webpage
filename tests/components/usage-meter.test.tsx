// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { UsageMeter } from "@/components/admin/UsageMeter";

const MB = 1024 ** 2;
const share = ({ percent, quota }: { percent: string; quota: string }) => `${percent}% of ${quota}`;

describe("UsageMeter", () => {
  it("shows how much of the quota is used", () => {
    render(<UsageMeter label="Database" bytes={50 * MB} quota={500 * MB} share={share} locale="en" />);
    const meter = screen.getByRole("meter", { name: "Database" });
    expect(meter).toHaveAttribute("aria-valuenow", String(50 * MB));
    expect(meter).toHaveAttribute("aria-valuemax", String(500 * MB));
    expect((meter.firstChild as HTMLElement).style.width).toBe("10%");
    expect((meter.firstChild as HTMLElement).className).toContain("bg-atzar-gold");
    expect(screen.getByText("10% of 500 MB")).toBeVisible();
  });

  it("turns red from 80% and never overflows the bar", () => {
    render(<UsageMeter label="Database" bytes={600 * MB} quota={500 * MB} share={share} locale="en" />);
    const bar = screen.getByRole("meter").firstChild as HTMLElement;
    expect(bar.style.width).toBe("100%");
    expect(bar.className).toContain("bg-party-red");
  });
});
