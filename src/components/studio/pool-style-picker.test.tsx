import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { PoolStylePicker, styleSummary } from "./pool-style-picker";
import { initialPoolRemix, tileLabel, type AssetCandidates, type PoolRemix } from "@/lib/api/asset-candidates";

const styles: PoolRemix[] = [
  { id: "nectar-pour", pool: "flp", name: "Aloe Berry Nectar poured outdoors", label: "Forever resource", fits: true, preselected: true,
    remix: { format: "single-take product demo", pacing: "slow, one continuous take" } },
  { id: "argi-track", pool: "flp", name: "ARGI+ on a stadium track", label: "Forever resource", fits: false, preselected: false, remix: { format: "brand film" } },
];

afterEach(cleanup);

describe("PoolStylePicker", () => {
  it("shows nothing when the pools offer no style", () => {
    const { container } = render(<PoolStylePicker styles={[]} value="" onChange={() => {}} />);
    expect(container.innerHTML).toBe("");
  });

  it("marks the style made for this product and lets the owner pick another or none", () => {
    const onChange = vi.fn();
    render(<PoolStylePicker styles={styles} value="nectar-pour" onChange={onChange} />);
    expect(screen.getByRole("radio", { name: /Aloe Berry Nectar poured outdoors/ }).getAttribute("aria-checked")).toBe("true");
    expect(screen.getByText(/Forever resource · made for this product/)).toBeTruthy();
    fireEvent.click(screen.getByRole("radio", { name: /ARGI\+/ }));
    fireEvent.click(screen.getByRole("radio", { name: /No ready style/ }));
    expect(onChange.mock.calls).toEqual([["argi-track"], [""]]);
  });

  it("is switched off while a link remix is set", () => {
    render(<PoolStylePicker styles={styles} value="nectar-pour" onChange={() => {}} disabled />);
    expect((screen.getByRole("radio", { name: /ARGI\+/ }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText("Your remix link is followed instead.")).toBeTruthy();
  });
});

describe("pool helpers", () => {
  it("ticks the server's preselected style only", () => {
    const list = { candidates: [], remixes: styles } as unknown as AssetCandidates;
    expect(initialPoolRemix(list)).toBe("nectar-pour");
    expect(initialPoolRemix({ ...list, remixes: [{ ...styles[1] }] })).toBe("");
    expect(initialPoolRemix(undefined)).toBe("");
  });
  it("summarises a style and labels a business's own pool", () => {
    expect(styleSummary(styles[0])).toBe("single-take product demo, slow, one continuous take");
    expect(tileLabel({ source: "brand_pool", fits: true })).toBe("Your brand resource");
  });
});
