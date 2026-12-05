// Transfert payant : aperçus filigranés par défaut jusqu'au paiement,
// désactivables pour un client de confiance ; l'expéditeur voit l'image
// avec ou sans filigrane, le client voit les aperçus avant de payer.
import { describe, it, expect, vi, beforeAll } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { TransferPreviewWatermark } from "@/app/dashboard/outils/transferts-fichiers/components/transfer-preview-watermark";
import {
  previewDimensions,
  previewWatermarkLayout,
} from "@/app/dashboard/outils/transferts-fichiers/utils/preview-watermark";
import {
  TransferPaymentPanel,
  isLockedPreviewable,
} from "@/app/transfer/[shareLink]/components/transfer-payment-panel";

beforeAll(() => {
  globalThis.URL.createObjectURL = vi.fn(() => "blob:apercu");
  globalThis.URL.revokeObjectURL = vi.fn();
});

const photo = () => new File(["x"], "photo.jpg", { type: "image/jpeg" });

const afficherOption = (enabled = true) => {
  const onChange = vi.fn();
  const { container } = render(
    <TransferPreviewWatermark
      enabled={enabled}
      onChange={onChange}
      files={[{ id: "1", file: photo() }]}
    />,
  );
  // Image chargée : dimensions connues pour poser le filigrane
  const img = container.querySelector("img");
  Object.defineProperty(img, "naturalWidth", { value: 4000 });
  Object.defineProperty(img, "naturalHeight", { value: 3000 });
  fireEvent.load(img);
  return { onChange };
};

describe("Filigrane des aperçus : réglage de l'expéditeur", () => {
  it("activé : aperçu avec filigrane, bascule vers sans filigrane", () => {
    afficherOption(true);
    expect(
      screen.getByRole("switch", { name: "Filigrane sur les aperçus" }),
    ).toHaveAttribute("data-state", "checked");
    expect(screen.getByTestId("preview-watermark-overlay")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("radio", { name: "Sans filigrane" }));
    expect(screen.queryByTestId("preview-watermark-overlay")).toBeNull();
    expect(
      screen.getByText(/votre client verra le filigrane/),
    ).toBeInTheDocument();
  });

  it("désactivé (client de confiance) : aperçu net, bascule vers avec", () => {
    afficherOption(false);
    expect(screen.queryByTestId("preview-watermark-overlay")).toBeNull();
    fireEvent.click(screen.getByRole("radio", { name: "Avec filigrane" }));
    expect(screen.getByTestId("preview-watermark-overlay")).toBeInTheDocument();
  });

  it("l'interrupteur transmet le choix", () => {
    const { onChange } = afficherOption(true);
    fireEvent.click(
      screen.getByRole("switch", { name: "Filigrane sur les aperçus" }),
    );
    expect(onChange).toHaveBeenCalledWith(false);
  });

  it("sans image : l'interrupteur seul, pas d'aperçu", () => {
    render(
      <TransferPreviewWatermark
        enabled
        onChange={vi.fn()}
        files={[
          {
            id: "1",
            file: new File(["x"], "clip.mp4", { type: "video/mp4" }),
          },
        ]}
      />,
    );
    expect(screen.getByRole("switch")).toBeInTheDocument();
    expect(screen.queryByRole("radiogroup")).toBeNull();
  });

  it("reproduit le filigrane de l'API (1920 px au plus)", () => {
    expect(previewDimensions(4000, 3000)).toEqual({
      width: 1920,
      height: 1440,
    });
    expect(previewDimensions(800, 600)).toEqual({ width: 800, height: 600 });
    const { fontSize, positions } = previewWatermarkLayout(1920, 1440);
    expect(fontSize).toBe(Math.round(1440 / 14));
    expect(positions.length).toBeGreaterThan(10);
  });
});

describe("Page de paiement : aperçus avant paiement", () => {
  const files = [
    { id: "a", originalName: "photo.jpg", mimeType: "image/jpeg", size: 10 },
    {
      id: "b",
      originalName: "devis.pdf",
      mimeType: "application/pdf",
      size: 10,
    },
    { id: "c", originalName: "clip.mp4", mimeType: "video/mp4", size: 10 },
  ];

  it("ne propose l'aperçu que des images et PDF", () => {
    expect(files.filter(isLockedPreviewable).map((f) => f.id)).toEqual([
      "a",
      "b",
    ]);
    expect(
      isLockedPreviewable({ originalName: "x.jpg", isZipEntry: true }),
    ).toBe(false);
  });

  it("affiche les aperçus et ouvre la visionneuse", () => {
    const onPreview = vi.fn();
    render(
      <TransferPaymentPanel
        amount={25}
        currency="EUR"
        paymentMethods={["stripe"]}
        files={files}
        previewFiles={files.filter(isLockedPreviewable)}
        getPreviewSrc={(file) => `https://api.test/preview/${file.id}`}
        onPreview={onPreview}
        previewWatermark
        onPay={vi.fn()}
      />,
    );
    expect(
      screen.getByText("Filigrane retiré après paiement"),
    ).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: "Voir l'aperçu de photo.jpg" }),
    );
    expect(onPreview).toHaveBeenCalledWith(files[0], 0);
    expect(
      screen.queryByRole("button", { name: "Voir l'aperçu de clip.mp4" }),
    ).toBeNull();
    // Vidéo : tuile « aperçu après paiement »
    expect(
      screen.getByLabelText("clip.mp4 : aperçu disponible après paiement"),
    ).toBeInTheDocument();
    expect(screen.getAllByText("Aperçu après paiement")).toHaveLength(1);
  });

  it("aperçu de la 2e image : index dans la visionneuse, pas dans la liste", () => {
    const onPreview = vi.fn();
    const liste = [
      files[2],
      { id: "d", originalName: "b.png", mimeType: "image/png", size: 1 },
    ];
    render(
      <TransferPaymentPanel
        amount={25}
        paymentMethods={["stripe"]}
        files={liste}
        previewFiles={[liste[1]]}
        getPreviewSrc={() => "x"}
        onPreview={onPreview}
        onPay={vi.fn()}
      />,
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Voir l'aperçu de b.png" }),
    );
    expect(onPreview).toHaveBeenCalledWith(liste[1], 0);
  });

  it("aperçus désactivés par l'expéditeur : pas de bandeau", () => {
    render(
      <TransferPaymentPanel
        amount={25}
        paymentMethods={["stripe"]}
        files={files}
        previewFiles={[]}
        allowPreview={false}
        onPreview={vi.fn()}
        onPay={vi.fn()}
      />,
    );
    expect(screen.queryByText("Aperçu après paiement")).toBeNull();
  });

  it("sans filigrane : pas de mention", () => {
    render(
      <TransferPaymentPanel
        amount={25}
        paymentMethods={["stripe"]}
        files={files}
        previewFiles={[files[0]]}
        getPreviewSrc={() => "x"}
        onPreview={vi.fn()}
        previewWatermark={false}
        onPay={vi.fn()}
      />,
    );
    expect(screen.queryByText("Filigrane retiré après paiement")).toBeNull();
  });
});
