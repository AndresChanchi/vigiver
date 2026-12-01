# SPDX-License-Identifier: MIT OR Apache-2.0
import copy
import runpy
import unittest
from pathlib import Path

m=runpy.run_path(str(Path(__file__).with_name('verify-foundry-release.py')))


class CreationTests(unittest.TestCase):
    def setUp(self):
        self.sender='0x'+'11'*20
        self.address='0x'+'22'*20
        self.tx_hash='0x'+'33'*32
        self.block_hash='0x'+'44'*32
        self.expected=dict(address=self.address,transactionHash=self.tx_hash,blockNumber=100,gasUsed=21000)
        self.tx=dict(hash=self.tx_hash,**{'from':self.sender},to=None,value='0x0',chainId='0x2648',blockNumber='0x64',blockHash=self.block_hash,input='0x6000',gas='0x10000',maxFeePerGas='0x200')
        self.receipt=dict(transactionHash=self.tx_hash,**{'from':self.sender},to=None,contractAddress=self.address,blockNumber='0x64',blockHash=self.block_hash,status='0x1',gasUsed=hex(21000),effectiveGasPrice='0x100')

    def verify(self,tx=None,receipt=None):
        m['validate_creation'](self.expected,self.tx if tx is None else tx,self.receipt if receipt is None else receipt,self.sender,'0x6000')

    def test_valid_creation(self):
        self.verify()

    def test_bad_transaction(self):
        for k,v in [('chainId','0x1'),('from',self.address),('input','0x6001'),('to',self.address),('value','0x1'),('gas','0x1'),('blockNumber','0x65'),('maxFeePerGas','0x1')]:
            with self.subTest(k=k):
                t=copy.deepcopy(self.tx); t[k]=v
                with self.assertRaises(ValueError):
                    self.verify(tx=t)

    def test_bad_receipt(self):
        for k,v in [('status','0x0'),('contractAddress',self.sender),('blockHash','0x'+'55'*32),('gasUsed','0x1'),('from',self.address),('transactionHash','0x'+'66'*32)]:
            with self.subTest(k=k):
                r=copy.deepcopy(self.receipt); r[k]=v
                with self.assertRaises(ValueError):
                    self.verify(receipt=r)

    def test_strict_abi_words(self):
        self.assertEqual(m['decode_address']('0x'+'00'*12+'11'*20),self.sender)
        self.assertFalse(m['decode_bool']('0x'+'00'*32))
        self.assertTrue(m['decode_bool']('0x'+'00'*31+'01'))
        for fn,value in [('decode_address','0x'+'11'*32),('decode_bool','0x'+'00'*31+'02'),('decode_word','0x01')]:
            with self.assertRaises(ValueError):
                m[fn](value)

    def test_native_budget(self):
        e=m['TARGET']; tx=dict(hash=e['transactionHash'],gas=hex(291138)); r=dict(blockHash=self.block_hash,gasUsed=hex(e['gasUsed']),effectiveGasPrice=hex(112500000000))
        n=dict(result='PASS',network='qorechain-diana',transactionHash=tx['hash'],sender=m['DEPLOYER'],contractAddress=e['address'],executionBlockHash=r['blockHash'],executionHeight=e['blockNumber'],openingHeight=e['openingHeight'],expiryHeight=e['expiryHeight'],windowDurationBlocks=1000,windowMaxTransactions=1,windowUsedTransactions=1,windowMaximumUqor='1000000',windowConsumedUqor='58228',windowChargeUqor='58228',gasLimit=291138,gasUsed=e['gasUsed'],effectiveGasPriceWei='112500000000',receiptFeeWei=str(e['gasUsed']*112500000000),nativeTransactionValueWei='0',transactionsBroadcast=0)
        m['validate_native'](e,n,tx,r)
        for k,v in [('windowChargeUqor','1'),('windowUsedTransactions',0),('openingHeight',1),('receiptFeeWei','1')]:
            with self.subTest(k=k):
                bad=dict(n); bad[k]=v
                with self.assertRaises(ValueError):
                    m['validate_native'](e,bad,tx,r)
