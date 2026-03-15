"""
app.py - Flask REST API for Movie Recommendation System
"""

from flask import Flask, jsonify, request
from flask_cors import CORS
from recommender import MovieRecommender

app = Flask(__name__)
CORS(app)  # Allow all origins for local development

# Initialize the recommender at startup (loads data & builds similarity matrix)
print("🎬 Loading Movie Recommender Engine...")
recommender = MovieRecommender()
print("🚀 Recommender ready!")

# ────────────────────────────────────────────────
# ROUTES
# ────────────────────────────────────────────────

@app.route('/', methods=['GET'])
def home():
    return jsonify({
        'service': 'Movie Recommendation API',
        'version': '1.0',
        'endpoints': {
            '/api/popular': 'GET top rated movies',
            '/api/recommend': 'GET ?movie=<title>&n=<count>',
            '/api/search': 'GET ?q=<query>',
            '/api/movies': 'GET all movie titles',
        }
    })


@app.route('/api/popular', methods=['GET'])
def popular():
    """Return top-rated popular movies."""
    n = int(request.args.get('n', 20))
    movies = recommender.get_popular_movies(n=n)
    return jsonify({
        'success': True,
        'count': len(movies),
        'results': movies
    })


@app.route('/api/recommend', methods=['GET'])
def recommend():
    """Return movie recommendations for a given title."""
    movie = request.args.get('movie', '').strip()
    n = int(request.args.get('n', 8))

    if not movie:
        return jsonify({'success': False, 'error': 'Please provide a movie title via ?movie=<title>'}), 400

    results = recommender.get_recommendations(movie, n=n)

    if not results:
        return jsonify({
            'success': False,
            'error': f'Movie "{movie}" not found. Try /api/movies to see available titles.'
        }), 404

    return jsonify({
        'success': True,
        'query': movie,
        'count': len(results),
        'results': results
    })


@app.route('/api/search', methods=['GET'])
def search():
    """Search movies by title keyword."""
    query = request.args.get('q', '').strip()
    limit = int(request.args.get('limit', 10))

    if not query:
        return jsonify({'success': False, 'error': 'Please provide a search query via ?q=<query>'}), 400

    results = recommender.search_movies(query, limit=limit)
    return jsonify({
        'success': True,
        'query': query,
        'count': len(results),
        'results': results
    })


@app.route('/api/movies', methods=['GET'])
def all_movies():
    """Return all movie titles (for autocomplete)."""
    titles = recommender.get_all_titles()
    return jsonify({
        'success': True,
        'count': len(titles),
        'titles': titles
    })


# ────────────────────────────────────────────────
# ERROR HANDLERS
# ────────────────────────────────────────────────

@app.errorhandler(404)
def not_found(e):
    return jsonify({'success': False, 'error': 'Endpoint not found'}), 404

@app.errorhandler(500)
def server_error(e):
    return jsonify({'success': False, 'error': 'Internal server error'}), 500


if __name__ == '__main__':
    print("✨ Starting Flask server on http://localhost:5000")
    app.run(debug=True, host='0.0.0.0', port=5000)
