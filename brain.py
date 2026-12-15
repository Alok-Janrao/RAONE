"""
brain.py — Swappable AI brain layer for AION.

Every brain implements the same interface:
    ask(messages: list) -> str
    ask_stream(messages: list) -> generator of str

`messages` follows the standard chat-completions shape:
    [{"role": "system"|"user"|"assistant", "content": "..."}, ...]

To swap brains, change ONE line in aion.py / aion_gui.py:
    from brain import GroqBrain   # free (active default)
    from brain import GPTBrain    # needs OpenAI credits + OPENAI_API_KEY
"""

import os
from abc import ABC, abstractmethod

from dotenv import load_dotenv
load_dotenv()  # loads variables from .env into os.environ


class Brain(ABC):
    """Interface every brain must implement."""

    @abstractmethod
    def ask(self, messages: list) -> str:
        """Send the conversation so far and return the reply text."""
        raise NotImplementedError

    @abstractmethod
    def ask_stream(self, messages: list):
        """Send the conversation and yield chunks of the reply as they arrive."""
        raise NotImplementedError


class GroqBrain(Brain):
    """Active brain: Groq's free-tier GPT-OSS 120B."""

    def __init__(self, model: str = "openai/gpt-oss-120b"):
        try:
            from groq import Groq
        except ImportError as e:
            raise ImportError(
                "The 'groq' package is required for GroqBrain. "
                "Install it with: pip install groq"
            ) from e

        api_key = os.environ.get("GROQ_API_KEY")
        if not api_key:
            raise EnvironmentError(
                "GROQ_API_KEY is not set. Get a free key at "
                "https://console.groq.com and set it as an environment variable."
            )

        self.client = Groq(api_key=api_key)
        self.model = model

    def ask(self, messages: list) -> str:
        response = self.client.chat.completions.create(
            model=self.model,
            messages=messages,
        )
        return response.choices[0].message.content

    def ask_stream(self, messages: list):
        """Stream the reply chunk-by-chunk. Yields strings."""
        stream = self.client.chat.completions.create(
            model=self.model,
            messages=messages,
            stream=True,
        )
        for chunk in stream:
            delta = chunk.choices[0].delta
            if delta and delta.content:
                yield delta.content


class GPTBrain(Brain):
    """Available brain: OpenAI's gpt-4o-mini (needs API credits)."""

    def __init__(self, model: str = "gpt-4o-mini"):
        try:
            from openai import OpenAI
        except ImportError as e:
            raise ImportError(
                "The 'openai' package is required for GPTBrain. "
                "Install it with: pip install openai"
            ) from e

        api_key = os.environ.get("OPENAI_API_KEY")
        if not api_key:
            raise EnvironmentError(
                "OPENAI_API_KEY is not set. Make sure it's in your .env file."
            )

        self.client = OpenAI(api_key=api_key)
        self.model = model

    def ask(self, messages: list) -> str:
        response = self.client.chat.completions.create(
            model=self.model,
            messages=messages,
        )
        return response.choices[0].message.content

    def ask_stream(self, messages: list):
        """Stream the reply chunk-by-chunk (OpenAI version)."""
        stream = self.client.chat.completions.create(
            model=self.model,
            messages=messages,
            stream=True,
        )
        for chunk in stream:
            delta = chunk.choices[0].delta
            if delta and delta.content:
                yield delta.content


class MyOwnBrain(Brain):
    """Future placeholder: plug in a self-hosted or custom model here."""

    def __init__(self, model: str = "my-own-model"):
        self.model = model

    def ask(self, messages: list) -> str:
        raise NotImplementedError(
            "MyOwnBrain is a placeholder. Implement ask() when your custom "
            "model is ready."
        )

    def ask_stream(self, messages: list):
        raise NotImplementedError(
            "MyOwnBrain is a placeholder. Implement ask_stream() when your "
            "custom model is ready."
        )