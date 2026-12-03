"""Integra fotos e ilustrações nos cards do portal (locais.json e atrativos.json).

Duas etapas, ambas idempotentes:

    python3 scripts/integra_fotos_cards.py fotos <resultados/*.json> --pedidos DIR
        Converte cada foto real escolhida pela pesquisa para
        assets/img/cards/<id>.jpg, grava o caminho e o crédito no JSON de dados
        e escreve um pedido de ilustração (<DIR>/<lote>/<id>.json) para cada
        item sem foto.

    python3 scripts/integra_fotos_cards.py ilustracoes <pasta-com-png>
        Converte as ilustrações geradas (<id>.png) e marca os itens como
        ilustrativos, só onde ainda não houver foto real.

As imagens saem em JPEG de até 1200 px de largura, qualidade 82, sem
metadados, convertidas pelo ImageMagick.
"""

from __future__ import annotations

import argparse
import json
import logging
import re
import shutil
import subprocess
from pathlib import Path
from typing import Any

RAIZ = Path(__file__).resolve().parent.parent
DESTINO = RAIZ / "assets/img/cards"
ARQ_LOCAIS = RAIZ / "data/locais.json"
ARQ_ATRATIVOS = RAIZ / "data/atrativos.json"
POR_LOTE = 8

log = logging.getLogger("integra_fotos_cards")


def ler_json(caminho: Path) -> Any:
    """Lê um arquivo JSON em UTF-8.

    Args:
        caminho: arquivo a ler.

    Returns:
        O conteúdo decodificado.
    """
    return json.loads(caminho.read_text(encoding="utf-8"))


def gravar_json(caminho: Path, dados: Any) -> None:
    """Grava JSON com indentação de 2 espaços, de forma atômica.

    Args:
        caminho: arquivo de destino.
        dados: conteúdo a gravar.
    """
    parcial = caminho.with_suffix(".json.part")
    parcial.write_text(
        json.dumps(dados, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    parcial.replace(caminho)


def converter(origem: Path, ident: str) -> Path:
    """Converte uma imagem para o JPEG do card.

    Args:
        origem: imagem de entrada (JPEG, PNG, WebP etc.).
        ident: id do card, usado no nome do arquivo.

    Returns:
        Caminho do JPEG gerado.

    Raises:
        RuntimeError: se o ImageMagick falhar.
    """
    DESTINO.mkdir(parents=True, exist_ok=True)
    final = DESTINO / f"{ident}.jpg"
    parcial = DESTINO / f"{ident}.part.jpg"
    magick = shutil.which("magick") or "magick"
    proc = subprocess.run(  # noqa: S603 - argumentos fixos, sem shell
        [
            magick,
            f"{origem}[0]",
            "-auto-orient",
            "-resize",
            "1200x1200>",
            "-strip",
            "-quality",
            "82",
            "-sampling-factor",
            "4:2:0",
            "-interlace",
            "JPEG",
            str(parcial),
        ],
        capture_output=True,
        text=True,
        check=False,
    )
    if proc.returncode != 0:
        raise RuntimeError(f"magick falhou em {origem}: {proc.stderr.strip()}")
    parcial.replace(final)
    return final


class Dados:
    """Os dois arquivos de dados, indexados por (fonte, id)."""

    def __init__(self) -> None:
        """Carrega locais.json e atrativos.json."""
        self.locais = ler_json(ARQ_LOCAIS)
        self.atrativos = ler_json(ARQ_ATRATIVOS)
        # um id pode se repetir (mesmo local em duas categorias): guarda todos
        self.indice: dict[tuple[str, str], list[dict[str, Any]]] = {}
        for item in self.locais:
            self.indice.setdefault(("locais", item["id"]), []).append(item)
        for item in self.atrativos:
            self.indice.setdefault(("atrativos", item["id"]), []).append(item)

    def tem_foto_real(self, fonte: str, ident: str) -> bool:
        """Diz se o item já tem foto real (não ilustrativa).

        Args:
            fonte: "locais" ou "atrativos".
            ident: id do item.

        Returns:
            Verdadeiro se houver foto que não seja ilustração.
        """
        item = self.indice[(fonte, ident)][0]
        if fonte == "locais":
            return bool(item.get("foto")) and not item.get("foto_ilustrativa")
        return bool(item.get("img")) and not item.get("img_ilustrativa")

    def definir(self, fonte: str, ident: str, jpg: Path, credito: str | None) -> None:
        """Aponta o item para a imagem; sem crédito, marca como ilustrativa.

        Args:
            fonte: "locais" ou "atrativos".
            ident: id do item.
            jpg: JPEG do card dentro de assets/img.
            credito: crédito da foto real, ou None para ilustração.
        """
        rel = jpg.relative_to(RAIZ).as_posix()
        chave = "foto" if fonte == "locais" else "img"
        if fonte == "atrativos":
            rel = rel.removeprefix("assets/img/").removesuffix(".jpg")
        for item in self.indice[(fonte, ident)]:
            item[chave] = rel
            item.pop(f"{chave}_credito", None)
            item.pop(f"{chave}_ilustrativa", None)
            if credito:
                item[f"{chave}_credito"] = credito
            else:
                item[f"{chave}_ilustrativa"] = True

    def salvar(self) -> None:
        """Grava os dois arquivos de dados."""
        gravar_json(ARQ_LOCAIS, self.locais)
        gravar_json(ARQ_ATRATIVOS, self.atrativos)


def acervo(arquivo: str) -> str | None:
    """Devolve o caminho relativo se a foto já for do acervo do site.

    Args:
        arquivo: caminho informado pela pesquisa.

    Returns:
        Caminho relativo a partir da raiz, ou None se vier de fora.
    """
    caminho = Path(arquivo).resolve()
    if caminho.is_relative_to(RAIZ / "assets") and caminho.suffix == ".jpg":
        return caminho.relative_to(RAIZ).as_posix()
    return None


def credito_curto(credito: str) -> str:
    """Encurta o crédito para caber no selo sobre a imagem do card.

    Tira os parênteses explicativos ("Google Maps (foto publicada...)"
    vira "Google Maps"), mas mantém a licença Creative Commons e troca
    "Instagram do X (@perfil)" por "Instagram @perfil".

    Args:
        credito: crédito completo informado pela pesquisa.

    Returns:
        O crédito curto.
    """
    texto = credito.strip()
    perfil = re.search(r"\((@[\w.]+)\)", texto)
    if texto.startswith("Instagram") and perfil:
        return f"Instagram {perfil.group(1)}"

    def sem_nota(achado: re.Match[str]) -> str:
        nota = achado.group(0)
        return nota if nota.startswith(" (CC") else ""

    return re.sub(r"\s*\([^()]*\)", sem_nota, texto).strip()


def aplicar_foto(dados: Dados, res: dict[str, Any]) -> bool:
    """Aplica a foto real de um resultado da pesquisa.

    Args:
        dados: arquivos de dados carregados.
        res: um item do resultado da pesquisa.

    Returns:
        Verdadeiro se a foto foi aplicada.
    """
    fonte, ident = res["fonte"], res["id"]
    rel = acervo(res["arquivo"])
    if rel and fonte == "atrativos" and not rel.startswith("assets/img/"):
        rel = None  # atrativos só apontam para assets/img: converte uma cópia
    if rel:
        for item in dados.indice[(fonte, ident)]:
            if fonte == "locais":
                item["foto"] = rel
            else:
                item["img"] = rel.removeprefix("assets/img/").removesuffix(".jpg")
        return True
    origem = Path(res["arquivo"])
    if not origem.is_file():
        log.warning("%s: arquivo da foto não encontrado (%s)", ident, origem)
        return False
    try:
        jpg = converter(origem, ident)
    except RuntimeError as erro:
        log.warning("%s: %s", ident, erro)
        return False
    dados.definir(fonte, ident, jpg, credito_curto(res.get("credito") or "divulgação"))
    return True


def etapa_fotos(resultados: list[Path], pedidos: Path) -> int:
    """Aplica as fotos reais e escreve os pedidos de ilustração.

    Args:
        resultados: arquivos JSON produzidos pela pesquisa.
        pedidos: pasta onde gravar os lotes de pedidos.

    Returns:
        Código de saída (0 = sucesso).
    """
    dados = Dados()
    a_gerar: list[dict[str, Any]] = []
    fotos = 0
    for arq in resultados:
        for res in ler_json(arq):
            if (res.get("fonte"), res.get("id")) not in dados.indice:
                log.warning("%s: item desconhecido em %s", res.get("id"), arq.name)
                continue
            eh_foto = res.get("status") == "foto" and res.get("arquivo")
            if eh_foto and aplicar_foto(dados, res):
                fotos += 1
                continue
            if not dados.tem_foto_real(res["fonte"], res["id"]):
                a_gerar.append(res)
    dados.salvar()
    for n, res in enumerate(a_gerar):
        if not res.get("prompt"):
            log.warning("%s: sem foto e sem prompt", res["id"])
            continue
        lote = pedidos / f"lote{n // POR_LOTE + 1:02d}"
        lote.mkdir(parents=True, exist_ok=True)
        gravar_json(lote / f"{res['id']}.json", {"prompt": res["prompt"]})
    log.info("fotos reais aplicadas: %d; ilustrações pedidas: %d", fotos, len(a_gerar))
    return 0


def etapa_ilustracoes(pasta: Path) -> int:
    """Converte as ilustrações geradas e marca os itens como ilustrativos.

    Args:
        pasta: pasta com os PNG gerados (<id>.png).

    Returns:
        Código de saída (0 = sucesso).
    """
    dados = Dados()
    por_id = {ident: fonte for fonte, ident in dados.indice}
    aplicadas = 0
    for png in sorted(pasta.glob("*.png")):
        ident = png.stem
        fonte = por_id.get(ident)
        if fonte is None or dados.tem_foto_real(fonte, ident):
            continue
        dados.definir(fonte, ident, converter(png, ident), None)
        aplicadas += 1
    dados.salvar()
    log.info("ilustrações aplicadas: %d", aplicadas)
    return 0


def main() -> int:
    """Interpreta a linha de comando e roda a etapa pedida.

    Returns:
        Código de saída.
    """
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    sub = parser.add_subparsers(dest="etapa", required=True)
    p_fotos = sub.add_parser("fotos", help="aplica fotos reais e gera pedidos")
    p_fotos.add_argument("resultados", nargs="+", type=Path)
    p_fotos.add_argument("--pedidos", type=Path, required=True)
    p_ilu = sub.add_parser("ilustracoes", help="aplica ilustrações geradas")
    p_ilu.add_argument("pasta", type=Path)
    args = parser.parse_args()
    if args.etapa == "fotos":
        faltando = [str(r) for r in args.resultados if not r.is_file()]
        if faltando:
            parser.error(f"resultados inexistentes: {', '.join(faltando)}")
        return etapa_fotos(args.resultados, args.pedidos)
    if not args.pasta.is_dir():
        parser.error(f"pasta inexistente: {args.pasta}")
    return etapa_ilustracoes(args.pasta)


if __name__ == "__main__":
    raise SystemExit(main())
