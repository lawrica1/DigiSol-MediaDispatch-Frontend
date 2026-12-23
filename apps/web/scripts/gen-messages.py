#!/usr/bin/env python3
"""Builds messages/en.json and messages/fr.json.

Module and tab labels come from @md/core MODULES (design pack v1.0); French labels are kept here.
UI strings live in messages/ui.en.json and messages/ui.fr.json and are merged in. Fails if any French label is missing.
"""
import json, pathlib, subprocess, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
mods = json.loads(subprocess.check_output(
    ["node", "-e", "import('@md/core').then(m=>process.stdout.write(JSON.stringify(m.MODULES)))"], cwd=ROOT))

FR_GROUPS = {"Workspace": "Espace de travail", "Create": "Créer", "Plan": "Planifier", "Connect": "Connecter",
             "Collaborate": "Collaborer", "Engage": "Interagir", "Measure": "Mesurer", "Admin": "Administration",
             "Platform": "Plateforme"}
FR_MODULES = {
 "dashboard": "Tableau de bord", "compose": "Rédaction", "studio": "Studio créatif", "campaigns": "Campagnes",
 "calendar": "Calendrier et planification", "media": "Médiathèque", "channels": "Canaux", "ai": "Pôle IA",
 "approvals": "Validations et circuit", "inbox": "Boîte de réception unifiée", "analytics": "Statistiques et rapports",
 "seo": "SEO et visibilité", "geo": "Audience et géo", "notifications": "Notifications",
 "billing": "Facturation et abonnements", "team": "Équipe et accès", "brand": "Kits de marque",
 "security": "Sécurité et audit", "settings": "Paramètres", "admin": "Super administration",
 "video": "Studio vidéo", "clients": "Clients et portefeuille"}
FR_TABS = {
 "Overview": "Vue d'ensemble", "Today's Schedule": "Programme du jour", "Channel Health": "État des canaux",
 "Campaign Pulse": "Pouls des campagnes", "Quick Create": "Création rapide", "Master Post": "Publication maître",
 "Per-Platform Versions": "Versions par plateforme", "Media": "Médias", "Preflight Check": "Contrôle avant envoi",
 "Preview": "Aperçu", "Schedule & Publish": "Programmer et publier", "Start Wizard": "Assistant de démarrage",
 "Template Library": "Bibliothèque de modèles", "Template Detail": "Détail du modèle", "Campaign Kits": "Kits de campagne",
 "Canvas Editor": "Éditeur de canevas", "Doodle Tools": "Outils de dessin", "AI Generate": "Générer avec l'IA",
 "Brand Check": "Contrôle de marque", "Export & Resize": "Exporter et redimensionner", "Campaign List": "Liste des campagnes",
 "Campaign Builder": "Création de campagne", "Content Plan": "Plan de contenu", "A/B Variants": "Variantes A/B",
 "Boost & Paid Ads": "Boost et publicité payante", "Results": "Résultats", "Month / Week / Day": "Mois / semaine / jour",
 "Queue & Time Slots": "File et créneaux", "Best-Time Suggestions": "Meilleurs horaires", "Holidays & Events": "Fêtes et événements",
 "Recurring Posts": "Publications récurrentes", "All Assets": "Tous les fichiers", "Folders & Tags": "Dossiers et étiquettes",
 "Brand Assets": "Éléments de marque", "Stock & AI Images": "Images libres et IA", "Usage Rights & Expiry": "Droits d'usage et expiration",
 "Trash": "Corbeille", "Connected Accounts": "Comptes connectés", "Add Channel": "Ajouter un canal",
 "Platform Limits": "Limites des plateformes", "Posting Rules": "Règles de publication", "Copywriter": "Rédacteur",
 "Image Generator": "Générateur d'images", "Voice-over": "Voix off", "Hashtag & Caption Optimizer": "Optimiseur de hashtags et légendes",
 "Translator": "Traducteur", "Provider Keys & Usage": "Clés fournisseurs et consommation", "Prompt Library": "Bibliothèque de prompts",
 "My Approvals": "Mes validations", "Workflows": "Circuits", "Client Review Links": "Liens de revue client",
 "Comments & Versions": "Commentaires et versions", "Audit Trail": "Piste d'audit", "All Messages": "Tous les messages",
 "Comments": "Commentaires", "Direct Messages": "Messages privés", "WhatsApp": "WhatsApp", "Mentions": "Mentions",
 "Saved Replies": "Réponses enregistrées", "Assignments & SLA": "Attributions et SLA", "By Platform": "Par plateforme",
 "By Campaign": "Par campagne", "Post Performance": "Performance des publications", "Audience": "Audience",
 "Competitors": "Concurrents", "Report Builder & Scheduled Reports": "Générateur et rapports programmés",
 "SEO Overview": "Vue d'ensemble SEO", "Site Audit": "Audit du site", "Keyword Research": "Recherche de mots-clés",
 "Social Search Optimizer": "Optimiseur de recherche sociale", "Rank Tracking": "Suivi de positionnement",
 "Local SEO": "SEO local", "AI Search Visibility": "Visibilité dans la recherche IA", "Recommendations & Tasks": "Recommandations et tâches",
 "SEO Reports": "Rapports SEO", "Location Tagging": "Géolocalisation", "Store / Branch Locator": "Localisateur d'agences",
 "Geo-Targeted Campaigns": "Campagnes géociblées", "Engagement Heatmap": "Carte de chaleur d'engagement",
 "Contact Lists": "Listes de contacts", "Notification Center": "Centre de notifications", "Channels": "Canaux",
 "Rules": "Règles", "Delivery Log": "Journal d'envoi", "Plan & Usage": "Forfait et consommation",
 "Payment Methods": "Moyens de paiement", "Invoices & Receipts": "Factures et reçus", "Credits": "Crédits",
 "Payment History": "Historique des paiements", "Users": "Utilisateurs", "Roles & Permissions": "Rôles et permissions",
 "Workspaces": "Espaces de travail", "Invitations": "Invitations", "Sessions & Devices": "Sessions et appareils",
 "Logos": "Logos", "Colours": "Couleurs", "Fonts": "Polices", "Voice & Tone": "Voix et ton", "Do / Don't Rules": "À faire / à éviter",
 "Templates": "Modèles", "Audit Log": "Journal d'audit", "Login Activity": "Activité de connexion",
 "Bot & Threat Events": "Robots et menaces", "API Keys": "Clés API", "Data Export & Deletion": "Export et suppression des données",
 "Profile": "Profil", "Workspace": "Espace de travail", "Language & Region": "Langue et région", "Integrations": "Intégrations",
 "Webhooks": "Webhooks", "Developer API": "API développeur", "Tenants": "Organisations", "Plans & Pricing": "Forfaits et tarifs",
 "Platform App Credentials": "Identifiants des applications", "Feature Flags": "Fonctionnalités activables",
 "System Health": "État du système", "Support Tickets": "Tickets de support", "Video Wizard": "Assistant vidéo",
 "Script & Storyboard": "Script et storyboard", "Generate Scenes": "Générer les scènes", "Edit Timeline": "Montage",
 "Voice, Music & Captions": "Voix, musique et sous-titres", "Brand & Compliance Check": "Contrôle marque et conformité",
 "Render & Export": "Rendu et export", "Portfolio Overview": "Vue du portefeuille", "Internal Work": "Travail interne",
 "Client Accounts": "Comptes clients", "Contracts & Billing": "Contrats et facturation", "Time & Ad Spend": "Temps et dépenses pub",
 "Client Reports": "Rapports clients"}

def build(lang):
    out = {"groups": {}, "modules": {}}
    for m in mods:
        g = m["group"]
        out["groups"][g] = g if lang == "en" else FR_GROUPS[g]
        out["modules"][m["id"]] = {
            "name": m["name"] if lang == "en" else FR_MODULES[m["id"]],
            "tabs": {t["slug"]: (t["label"] if lang == "en" else FR_TABS[t["label"]]) for t in m["tabs"]},
        }
    ui = json.loads((ROOT / f"messages/ui.{lang}.json").read_text())
    ui.update(out)
    return ui

missing = sorted({t["label"] for m in mods for t in m["tabs"]} - FR_TABS.keys()) + sorted({m["id"] for m in mods} - FR_MODULES.keys())
if missing:
    sys.exit(f"missing French labels: {missing}")
en, fr = build("en"), build("fr")

def keys(d, p=""):
    return {p + k for k, v in d.items() for _ in [0]} | {x for k, v in d.items() if isinstance(v, dict) for x in keys(v, p + k + ".")}
if keys(en) != keys(fr):
    sys.exit(f"EN/FR key mismatch: {sorted(keys(en) ^ keys(fr))}")
for lang, d in (("en", en), ("fr", fr)):
    (ROOT / f"messages/{lang}.json").write_text(json.dumps(d, ensure_ascii=False, indent=1) + "\n")
print(f"messages: {len(mods)} modules, {sum(len(m['tabs']) for m in mods)} tabs, {len(keys(en))} keys per language")
