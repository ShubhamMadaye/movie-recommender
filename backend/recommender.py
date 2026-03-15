"""
recommender.py - Content-Based Movie Recommendation Engine
Uses TF-IDF vectorization + Cosine Similarity to find similar movies.
"""

import pandas as pd
import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity
import os

class MovieRecommender:
    def __init__(self):
        self.movies_df = None
        self.cosine_sim = None
        self.indices = None
        self._load_and_train()

    def _load_and_train(self):
        """Load dataset and build the cosine similarity matrix."""
        data_path = os.path.join(os.path.dirname(__file__), '..', 'data', 'movies.csv')
        
        if not os.path.exists(data_path):
            raise FileNotFoundError(
                f"Dataset not found at {data_path}. "
                "Please run: python data_prep.py"
            )

        self.movies_df = pd.read_csv(data_path)
        print(f"✅ Loaded {len(self.movies_df)} movies from dataset.")

        # Fill missing combined_features
        if 'combined_features' not in self.movies_df.columns:
            self.movies_df['combined_features'] = (
                self.movies_df['genres'].fillna('') + ' ' +
                self.movies_df['keywords'].fillna('') + ' ' +
                self.movies_df['cast'].fillna('') + ' ' +
                self.movies_df['director'].fillna('')
            )
        else:
            self.movies_df['combined_features'] = self.movies_df['combined_features'].fillna('')

        # Build TF-IDF matrix
        tfidf = TfidfVectorizer(
            stop_words='english',
            ngram_range=(1, 2),
            min_df=1
        )
        tfidf_matrix = tfidf.fit_transform(self.movies_df['combined_features'])
        print(f"✅ TF-IDF matrix shape: {tfidf_matrix.shape}")

        # Compute cosine similarity
        self.cosine_sim = cosine_similarity(tfidf_matrix, tfidf_matrix)
        print("✅ Cosine similarity matrix computed.")

        # Create reverse index: title -> DataFrame index
        self.movies_df['title_lower'] = self.movies_df['title'].str.lower()
        self.indices = pd.Series(
            self.movies_df.index,
            index=self.movies_df['title_lower']
        )

    def get_recommendations(self, movie_title: str, n: int = 8):
        """
        Returns top-N recommended movies for a given title.
        Uses cosine similarity on TF-IDF features.
        """
        title_lower = movie_title.lower().strip()
        
        # Fuzzy match: find closest title
        if title_lower not in self.indices:
            # Try partial match
            matches = [t for t in self.indices.index if title_lower in t]
            if not matches:
                return []
            title_lower = matches[0]
        
        idx = self.indices[title_lower]
        if isinstance(idx, pd.Series):
            idx = idx.iloc[0]

        # Get similarity scores for all movies
        sim_scores = list(enumerate(self.cosine_sim[idx]))
        # Sort by similarity (descending), skip itself
        sim_scores = sorted(sim_scores, key=lambda x: x[1], reverse=True)
        sim_scores = [s for s in sim_scores if s[0] != idx]
        sim_scores = sim_scores[:n]

        movie_indices = [i[0] for i in sim_scores]
        similarity_values = [round(float(i[1]), 3) for i in sim_scores]

        result = self.movies_df.iloc[movie_indices].copy()
        result['similarity_score'] = similarity_values
        
        return self._format_results(result)

    def search_movies(self, query: str, limit: int = 10):
        """Search movies by title keyword."""
        query_lower = query.lower().strip()
        mask = self.movies_df['title_lower'].str.contains(query_lower, na=False)
        results = self.movies_df[mask].head(limit)
        return self._format_results(results)

    def get_popular_movies(self, n: int = 20):
        """Return top-rated movies sorted by rating."""
        popular = self.movies_df.sort_values('rating', ascending=False).head(n)
        return self._format_results(popular)

    def get_all_titles(self):
        """Return all movie titles for autocomplete."""
        return self.movies_df['title'].tolist()

    def _format_results(self, df):
        """Convert DataFrame rows to list of dicts for JSON serialization."""
        results = []
        for _, row in df.iterrows():
            results.append({
                'id': int(row.get('id', 0)),
                'title': str(row.get('title', '')),
                'genres': str(row.get('genres', '')),
                'year': int(row.get('year', 0)) if pd.notna(row.get('year')) else 0,
                'rating': float(row.get('rating', 0.0)),
                'overview': str(row.get('overview', '')),
                'poster': str(row.get('poster', '🎬')),
                'director': str(row.get('director', '')),
                'cast': str(row.get('cast', '')),
                'similarity_score': float(row.get('similarity_score', 0.0)) if 'similarity_score' in row else None,
            })
        return results
