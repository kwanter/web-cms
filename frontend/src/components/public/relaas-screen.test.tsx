import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { RelaasScreen } from "./listing";

afterEach(cleanup);

describe("RelaasScreen", () => {
  it("keeps the listing without the redundant publication footer", () => {
    const { container } = render(
      <RelaasScreen data={{
        breadcrumb: "Relaas",
        title: "Relaas panggilan sidang",
        items: [{ title: "Panggilan sidang terbaru", href: "/relaas/terbaru" }],
      }} />,
    );

    expect(screen.getByRole("heading", { level: 1, name: "Relaas panggilan sidang" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Panggilan sidang terbaru/ })).toHaveAttribute("href", "/relaas/terbaru");
    expect(screen.queryByText("Relaas panggilan sidang dipublikasikan oleh Pengadilan Negeri Tanah Grogot.")).not.toBeInTheDocument();
    expect(container.querySelector(".listing-footer")).toBeNull();
  });
});
