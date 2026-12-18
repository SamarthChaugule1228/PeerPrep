import hashlib
import hmac
import os
import unittest
from unittest.mock import AsyncMock, patch
from io import BytesIO

from fastapi.testclient import TestClient
from pypdf import PdfWriter
from pypdf.generic import DecodedStreamObject, DictionaryObject, NameObject
import main


def make_resume_pdf():
    writer = PdfWriter()
    page = writer.add_blank_page(width=612, height=792)
    font = DictionaryObject({NameObject('/Type'): NameObject('/Font'), NameObject('/Subtype'): NameObject('/Type1'), NameObject('/BaseFont'): NameObject('/Helvetica')})
    page[NameObject('/Resources')] = DictionaryObject({NameObject('/Font'): DictionaryObject({NameObject('/F1'): writer._add_object(font)})})
    stream = DecodedStreamObject()
    stream.set_data(b'BT /F1 12 Tf 72 720 Td (Sample candidate built a scheduling application using Python, JavaScript and MongoDB.) Tj ET')
    page[NameObject('/Contents')] = writer._add_object(stream)
    output = BytesIO()
    writer.write(output)
    return output.getvalue()


class ServiceTests(unittest.TestCase):
    def test_requires_service_authentication(self):
        with TestClient(main.app) as client:
            response = client.post('/internal/generate', json={'action': 'start', 'question': 'Question', 'topic': 'DSA', 'difficulty': 'Beginner', 'language': 'python', 'conversation': []})
        self.assertEqual(response.status_code, 401)

    def test_calls_graph_for_authenticated_requests(self):
        token = hmac.new(b'test-secret', b'peerprep-ai-service-v1', hashlib.sha256).hexdigest()
        with patch.dict(os.environ, {'JWT_SECRET': 'test-secret', 'GROQ_API_KEY': 'test-key'}), patch.object(main.graph, 'ainvoke', new=AsyncMock(return_value={'output': 'What is your approach?'})):
            with TestClient(main.app) as client:
                response = client.post('/internal/generate', headers={'x-service-token': token}, json={'action': 'start', 'question': 'Question', 'topic': 'DSA', 'difficulty': 'Beginner', 'language': 'python', 'conversation': []})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()['output'], 'What is your approach?')

    def test_extracts_resume_only_for_authorized_service(self):
        token = hmac.new(b'test-secret', b'peerprep-ai-service-v1', hashlib.sha256).hexdigest()
        with patch.dict(os.environ, {'JWT_SECRET': 'test-secret'}):
            with TestClient(main.app) as client:
                pdf = make_resume_pdf()
                self.assertEqual(client.post('/internal/extract-resume', content=pdf).status_code, 401)
                response = client.post('/internal/extract-resume', headers={'x-service-token': token}, content=pdf)
                self.assertEqual(response.status_code, 200)
                self.assertIn('scheduling application', response.json()['text'])
                self.assertEqual(client.post('/internal/extract-resume', headers={'x-service-token': token}, content=b'not a PDF').status_code, 400)


if __name__ == '__main__':
    unittest.main()
