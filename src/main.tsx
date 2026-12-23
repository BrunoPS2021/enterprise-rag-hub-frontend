import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App.tsx";

// Ponto de entrada da aplicação React: monta o componente raiz dentro de #root
createRoot(document.getElementById("root")!).render(
  // StrictMode ajuda a identificar efeitos colaterais e práticas inseguras em desenvolvimento
  <StrictMode>
    <App />
  </StrictMode>
);