/* Calendrier Alta-Rocca 2027 – petites interactions de la page */
(function () {
  // En-tête : petite bordure quand on fait défiler la page
  var entete = document.querySelector('.entete');
  if (entete) {
    var majEntete = function () { entete.classList.toggle('defile', window.scrollY > 8); };
    window.addEventListener('scroll', majEntete, { passive: true });
    majEntete();
  }

  // ---------- Choix de la quantité -> lien Stripe correspondant ----------
  var bouton = document.getElementById('bouton-paiement');
  if (bouton) {
    var textes = { '1': 'Précommander – 38 €', '2': 'Précommander 2 calendriers ou plus' };
    var majBouton = function () {
      var choisi = document.querySelector('input[name="formule"]:checked');
      var formule = choisi ? choisi.value : '1';
      bouton.href = bouton.getAttribute('data-lien-' + formule);
      bouton.textContent = textes[formule];
    };
    document.querySelectorAll('input[name="formule"]').forEach(function (r) {
      r.addEventListener('change', majBouton);
    });
    majBouton();

    // Tant que les vrais liens Stripe ne sont pas en place, on évite une page d'erreur
    bouton.addEventListener('click', function (e) {
      if (bouton.href.indexOf('REMPLACER') !== -1) {
        e.preventDefault();
        alert('Le paiement en ligne sera disponible très bientôt.');
      }
    });
  }

  // ---------- Visionneuse de la galerie ----------
  var dialog = document.getElementById('visionneuse');
  var boutons = Array.prototype.slice.call(document.querySelectorAll('#galerie button'));
  if (!dialog || !boutons.length || typeof dialog.showModal !== 'function') return;

  var img = document.getElementById('v-image');
  var titre = document.getElementById('v-titre');
  var legende = document.getElementById('v-legende');
  var courant = 0;

  function afficher(i) {
    courant = (i + boutons.length) % boutons.length;
    var vignette = boutons[courant].querySelector('img');
    var fig = boutons[courant].closest('figure').querySelector('figcaption');
    img.src = vignette.getAttribute('data-grand');
    img.alt = vignette.alt;
    titre.textContent = fig.querySelector('b').textContent + ' 2027';
    legende.textContent = fig.textContent.replace(fig.querySelector('b').textContent, '').trim()
      + ' · ' + (courant + 1) + ' / ' + boutons.length;
    // précharge la suivante
    var suiv = boutons[(courant + 1) % boutons.length].querySelector('img');
    new Image().src = suiv.getAttribute('data-grand');
  }

  boutons.forEach(function (b, i) {
    b.addEventListener('click', function () { afficher(i); dialog.showModal(); });
  });
  document.getElementById('v-fermer').addEventListener('click', function () { dialog.close(); });
  document.getElementById('v-prec').addEventListener('click', function () { afficher(courant - 1); });
  document.getElementById('v-suiv').addEventListener('click', function () { afficher(courant + 1); });

  dialog.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowLeft') afficher(courant - 1);
    if (e.key === 'ArrowRight') afficher(courant + 1);
  });
  // clic sur le fond = fermer
  dialog.addEventListener('click', function (e) {
    if (e.target === dialog || e.target.classList.contains('visionneuse-corps')) dialog.close();
  });
  // rend le focus à la vignette d'origine
  dialog.addEventListener('close', function () { boutons[courant].focus(); });

  // balayage sur mobile
  var x0 = null;
  dialog.addEventListener('touchstart', function (e) { x0 = e.touches[0].clientX; }, { passive: true });
  dialog.addEventListener('touchend', function (e) {
    if (x0 === null) return;
    var dx = e.changedTouches[0].clientX - x0;
    if (Math.abs(dx) > 50) afficher(courant + (dx < 0 ? 1 : -1));
    x0 = null;
  });
})();
