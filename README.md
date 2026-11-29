# Pawn — Chess Arena

PWA d’échecs mobile-first, autonome et sans compte.

## Lancer

Avec Node.js 18 ou supérieur :

```bash
npm start
```

Ouvrir ensuite `http://localhost:4173`.

Le serveur inclus sert l’application et relaie les salons WebSocket. Il ne
nécessite ni base de données, ni clé API, ni service tiers. Un même processus
peut donc être déployé tel quel derrière une URL HTTPS publique.

## Modes disponibles

- Duel 1v1
- Le Roi reste (file de challengers et série)
- Tournoi suisse (configuration des rondes et podium)
- Test local à deux sur le même écran

Les salons utilisent un code et une URL, se resynchronisent après un
rafraîchissement et acceptent jusqu’à huit participants. Sans serveur
WebSocket, un mode de secours `BroadcastChannel` garde le multijoueur entre
onglets du même navigateur.
