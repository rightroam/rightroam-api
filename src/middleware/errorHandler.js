// Toutes les erreurs renvoient un champ `message` qui correspond à une clé
// i18n déjà définie côté client (src/i18n/translations.ts), pour que
// l'app affiche directement un texte traduit sans mapping supplémentaire.

class ApiError extends Error {
  constructor(status, message, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function notFound(req, res) {
  res.status(404).json({ message: 'network_error', code: 'not_found' });
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  if (err instanceof ApiError) {
    return res.status(err.status).json({ message: err.message, code: err.code });
  }
  console.error(err);
  return res.status(500).json({ message: 'network_error', code: 'internal_error' });
}

module.exports = { ApiError, notFound, errorHandler };
