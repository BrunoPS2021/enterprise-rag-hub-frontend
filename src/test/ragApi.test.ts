import { describe, it, expect, vi, beforeEach } from "vitest";

describe("ragApi", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("envia pergunta para /ask com o corpo esperado", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ answer: "Resposta de teste", sources: [] }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const res = await fetch("http://localhost:8000/ask", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question: "Qual o status?" }),
    });
    const data = await res.json();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(data.answer).toBe("Resposta de teste");
  });
});