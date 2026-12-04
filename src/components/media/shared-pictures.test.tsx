import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

vi.mock("next/navigation", () => ({ useParams: () => ({ orgSlug: "ann" }) }));

import { SharedPictures } from "./brand-images-panel";

afterEach(cleanup);

describe("SharedPictures", () => {
  it("shows nothing when the business inherits no shared pictures", () => {
    const { container } = render(<SharedPictures images={[]} />);
    expect(container.innerHTML).toBe("");
  });

  it("lists inherited shared pictures read only, with where they come from", () => {
    render(
      <SharedPictures
        images={[
          { id: "shared-1", url: "https://portal.example.com/images/a.jpg", content_type: "image/jpeg", width: 1, height: 1, bytes: 0, uploaded_at: "", name: "Aloe Vera Gel", shared: "featured" },
          { id: "shared-2", url: "https://pub.example.com/pool/b.jpg", content_type: "image/jpeg", width: 1, height: 1, bytes: 0, uploaded_at: "", name: "Gel bottle", shared: "pool" },
        ]}
      />,
    );
    expect(screen.getByText("Shared pictures (2)")).toBeTruthy();
    expect(screen.getByText("Featured product picture")).toBeTruthy();
    expect(screen.getByText("Forever resource")).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });
});
