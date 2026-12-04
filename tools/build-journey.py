"""Generate the same static wayfinding on active POLY pages (no runtime dependency)."""
from pathlib import Path
import html
import re
import posixpath
import json
from html.parser import HTMLParser

ROOT = Path(__file__).resolve().parents[1]
NAV = [
    ('comprendre', 'Comprendre', 'comprendre.html'),
    ('corps', 'Explorer le corps', 'simulateur/web/anatomy.html'),
    ('experimenter', 'Expérimenter', 'simulateur/web/studio.html'),
    ('preuves', 'Consulter les preuves', 'simulateur/web/recherche.html'),
    ('parcours', 'Tous les parcours', 'simulateur/web/travaux.html'),
    ('contribuer', 'Contribuer', 'contribuer.html'),
]
PROOFS = {'c13','cogitate','humains','emotions-humain','emotions-films','recherche','emdr-protocole','emotion-protocole','protocol-heart-reference','etat-scientifique','documents','dossiers','canon','calibration','couverture','inventory','recette-repos','repos-debout','audit-thermique','revue544','suite'}
EXPERIMENTS = {'studio','metabolic-network-lab','poly-atelier','atelier','chaines','emotions','compare','experience-lumiere','p2-laboratoire','day-journal','echange-thermique'}
LOCAL = {'body-region-lab','reference-region-lab','skeleton-region-lab'}
GUIDES = {
 'simulateur/web/metabolic-network-lab.html': ('Une enquête à lire', 'Commence par les mécanismes possibles, puis compare les données et les inconnues. La carte te permet de suivre les liens documentés ; elle ne simule pas une propagation biologique.'),
 'simulateur/web/body-light.html': ('Un repère dans le corps', 'Saisis le nom d’une structure, sélectionne un résultat et lis sa provenance. Les repères affichés sont des volumes englobants, pas des formes anatomiques détaillées.'),
 'simulateur/web/experience-lumiere.html': ('Un modèle à comparer', 'Choisis les conditions de lumière et compare le scénario au témoin. Les résultats sont précalculés : tu explores un modèle statistique, distinct des mesures humaines.'),
 'simulateur/web/temperature-frontieres.html': ('Un modèle à comparer', 'Compare les conditions d’air et de rayonnement. Les températures affichées sont calculées ; les observations humaines se consultent dans leur dossier propre.'),
 'simulateur/cogitate/index.html': ('Un dossier expérimental à examiner', 'Commence par le contexte de l’expérience, puis explore les événements et les résultats documentés du tutoriel. Les signaux bruts n’ont pas été acquis ici.'),
 'pedagogie.html': ('Une question sur les émotions', 'Choisis une question ci-dessous pour entrer dans les documents. Les observations et les contextes restent séparés : ce lecteur ne simule pas une émotion.'),
}

def group(path, source):
    stem = Path(path).stem
    if path == 'index.html' or path == 'simulateur/web/cerveau.html': return None
    if stem in {'contribuer','fiche','connaissances','feuille-de-route'}: return 'contribuer'
    if stem in {'comprendre','anatomie-evenements','pedagogie','glossaire'}: return 'comprendre'
    if stem == 'travaux': return 'parcours'
    if stem in PROOFS or stem.startswith('observations-') or 'cogitate/' in path: return 'preuves'
    if stem in EXPERIMENTS or stem.startswith('temperature-') or 'membrane/' in path: return 'experimenter'
    if 'data-poly-env="sources"' in source: return 'preuves'
    return 'corps'

def rel(path, target):
    return posixpath.relpath(target, posixpath.dirname(path) or '.')

def explicit_document(source):
    # HTML permits omitted head/body tags. Locate real tokens, never CSS/JS text.
    if not re.search(r'<head\b', source, re.I):
        source=re.sub(r'(<html\b[^>]*>)',r'\1<head>',source,count=1)
    if '</head>' not in source:
        class Boundary(HTMLParser):
            boundary=None
            def handle_starttag(self,tag,attrs):
                if self.boundary is None and tag not in {'html','head','meta','link','title','style','script','base'}:
                    self.boundary=(self.getpos(),tag)
        parser=Boundary();parser.feed(source)
        if parser.boundary is None: raise ValueError('No document body found')
        (line,col),tag=parser.boundary
        offset=sum(len(s) for s in source.splitlines(keepends=True)[:line-1])+col
        source=source[:offset]+'</head>'+('' if tag=='body' else '<body>')+source[offset:]
    elif not re.search(r'<body\b',source,re.I):
        source=source.replace('</head>','</head><body>',1)
    if '</body>' not in source:
        source=source.replace('</html>','</body></html>') if '</html>' in source else source+'</body></html>'
    return source

def generate():
    pages = list(ROOT.glob('*.html')) + list((ROOT/'simulateur/web').glob('*.html'))
    pages += [ROOT/'simulateur/cogitate/index.html', ROOT/'simulateur/membrane/web/index.html']
    pages = sorted(p for p in pages if not p.name.startswith('accueil-v'))
    manifest=[]
    for file in pages:
        path=file.relative_to(ROOT).as_posix()
        source=file.read_text(encoding='utf-8')
        source=re.sub(r'<!-- poly-journey:start -->.*?<!-- poly-journey:end -->\n?', '', source, flags=re.S)
        source=re.sub(r'<!-- poly-journey-assets:start -->.*?<!-- poly-journey-assets:end -->\n?', '', source, flags=re.S)
        source=re.sub(r'<!-- poly-start:start -->.*?<!-- poly-start:end -->\n?', '', source, flags=re.S)
        source=re.sub(r'<!-- poly-context:start -->.*?<!-- poly-context:end -->\n?', '', source, flags=re.S)
        source=explicit_document(source)
        if 'data-poly-journey=' not in source:
            source=source.replace('<html ', '<html data-poly-journey="studio" ', 1)
        title=html.unescape(re.search(r'<title>(.*?)</title>',source,re.S).group(1))
        title=re.sub(r'^POLY\s*(?:STUDIO)?\s*[·—:/-]?\s*','',title).strip()
        section=group(path,source)
        links=[]
        for key,label,target in NAV:
            state=' aria-current="page"' if path==target else ' aria-current="true"' if key==section else ''
            links.append(f'<a href="{rel(path,target)}"{state}>{label}</a>')
        label='Accueil' if path in {'index.html','simulateur/web/cerveau.html'} else title
        breadcrumb=f'<a href="{rel(path,"index.html")}">Accueil</a><span aria-hidden="true">/</span>' if label!='Accueil' else ''
        banner=f'''<!-- poly-journey:start -->
<div class="poly-wayfinding" role="banner"><div class="poly-way-inner"><div class="poly-way-top"><a class="poly-home" href="{rel(path,'index.html')}" aria-label="POLY · accueil">POLY <span>Le vivant, pas à pas.</span></a><nav class="poly-global-nav" aria-label="Parcours POLY">{''.join(links)}</nav></div><div class="poly-breadcrumb">{breadcrumb}<span class="poly-page-label" aria-current="page">{html.escape(label)}</span><a class="poly-guide-link" href="{rel(path,'connaissances.html')}">Rechercher une fiche</a><a href="{rel(path,'comprendre.html')}">Première visite ? Commence ici</a></div></div></div>
<!-- poly-journey:end -->'''
        source=re.sub(r'(<body\b[^>]*>)',lambda m:m[1]+banner,source,count=1)
        context=f'''<!-- poly-context:start --><aside class="poly-context-wrap" aria-label="Partager et contribuer"><details><summary>Partager et enrichir cette référence</summary><div id="poly-context"><a href="{rel(path,'contribuer.html')}">Participer aux échanges publics</a></div></details></aside><!-- poly-context:end -->'''
        source=source.replace('<!-- poly-journey:end -->','<!-- poly-journey:end -->'+context,1)
        assets=f'''<!-- poly-journey-assets:start --><link rel="stylesheet" href="{rel(path,'assets/poly-journey.css')}?v=2"><script>if(window.self!==window.top)document.documentElement.setAttribute('data-poly-embedded','true');</script><script type="module" src="{rel(path,'assets/poly-context.mjs')}"></script><!-- poly-journey-assets:end -->'''
        source=source.replace('</head>',assets+'</head>',1)
        # Retain all original tool navigation; make its secondary role explicit.
        def contextual(match):
            header=match[0]
            if 'poly-local-header' not in header:
                if re.match(r'<header\s[^>]*class=',header):
                    header=re.sub(r'(<header\b[^>]*class=")',r'\1poly-local-header ',header,count=1)
                else:
                    header=header.replace('<header','<header class="poly-local-header"',1)
            if 'poly-local-links' not in header:
                header=re.sub(r'<nav\b[^>]*>.*?</nav>',lambda m:'<details class="poly-local-links"><summary>Raccourcis de cette page</summary>'+m[0]+'</details>',header,flags=re.S)
            return header
        source=re.sub(r'<header\b[^>]*>.*?</header>',contextual,source,flags=re.S)
        # Logo links always mean home, regardless of the current reader.
        source=re.sub(r'<a\b[^>]*class="(?:brand|logo)"[^>]*>',lambda m:re.sub(r'href="[^"]*"',f'href="{rel(path,"index.html")}"',m[0]),source)
        source=re.sub(r'<a\b[^>]*>\s*(?:←\s*)?POLY\s*</a>',lambda m:re.sub(r'href="[^"]*"',f'href="{rel(path,"index.html")}"',m[0]),source)
        guide=GUIDES.get(path)
        if Path(path).stem in LOCAL:
            guide=('Atelier local', 'Cet outil nécessite des blocs de données de travail qui ne sont pas distribués sur le site public. Pour explorer dès maintenant, utilise le catalogue léger ou les parcours publics.')
        if guide:
            extra=f' <a href="{rel(path,"simulateur/web/anatomy.html")}">Voir les parcours publics</a>' if Path(path).stem in LOCAL else ''
            note=f'<!-- poly-start:start --><div class="poly-start"><p><strong>{guide[0]}</strong></p><p>{guide[1]}{extra}</p></div><!-- poly-start:end -->'
            source=re.sub(r'(<main\b[^>]*>)',lambda m:m[0]+note,source,count=1)
        file.write_text(source,encoding='utf-8',newline='\n')
        manifest.append({'path':path,'section':section,'title':title})
    (ROOT/'assets/poly-journey-pages.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n',encoding='utf-8',newline='\n')
    print(f'Navigation commune : {len(manifest)} pages actives.')

if __name__=='__main__': generate()
